// Sign-in checks (lib/auth.ts): API routes refuse requests without a session; pages without one go to /login.
import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { accessDecision, currentUser, withAuth } from "@/lib/auth";

afterEach(() => vi.unstubAllEnvs());

describe("withAuth", () => {
  it("answers 401 without running the route when nobody is signed in", async () => {
    const handler = vi.fn<(req: Request) => Promise<Response>>(async () => Response.json({ secret: "wardrobe" }));
    const res = await withAuth(handler, async () => null)(new Request("http://x/api/chat"));
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: "Not signed in" });
    expect(handler).not.toHaveBeenCalled(); // no database read, no Claude call
  });

  it("runs the route with its arguments when someone is signed in", async () => {
    const handler = vi.fn(async (req: Request, ctx: { params: Promise<{ id: string }> }) =>
      Response.json({ url: req.url, id: (await ctx.params).id }),
    );
    const res = await withAuth(handler, async () => ({ id: "u1" }))(new Request("http://x/api/photos/7"), {
      params: Promise.resolve({ id: "7" }),
    });
    expect(await res.json()).toEqual({ url: "http://x/api/photos/7", id: "7" });
  });
});

describe("currentUser", () => {
  it("is the local user on the Mac (no cloud flag): sign-in is off", async () => {
    vi.stubEnv("CLOSET_CLOUD", "");
    expect(await currentUser()).toEqual({ id: "local" });
  });
});

describe("accessDecision", () => {
  it("lets everything through on local runs", () => {
    expect(accessDecision("/wardrobe", false, false)).toEqual({ action: "next" });
    expect(accessDecision("/api/chat", false, false)).toEqual({ action: "next" });
  });
  it("in the cloud without a session: pages go to /login, APIs get 401", () => {
    expect(accessDecision("/wardrobe", true, false)).toEqual({ action: "redirect", to: "/login" });
    expect(accessDecision("/", true, false)).toEqual({ action: "redirect", to: "/login" });
    expect(accessDecision("/api/chat", true, false)).toEqual({ action: "unauthorized" });
    expect(accessDecision("/api/photos/3", true, false)).toEqual({ action: "unauthorized" });
  });
  it("in the cloud: /login is open, and a signed-in user passes everywhere", () => {
    expect(accessDecision("/login", true, false)).toEqual({ action: "next" });
    expect(accessDecision("/wardrobe", true, true)).toEqual({ action: "next" });
    expect(accessDecision("/api/chat", true, true)).toEqual({ action: "next" });
  });
  it("doesn't treat look-alike paths as the login page", () => {
    expect(accessDecision("/login-other", true, false)).toEqual({ action: "redirect", to: "/login" });
    expect(accessDecision("/apix", true, false)).toEqual({ action: "redirect", to: "/login" });
  });
});

describe("every API route needs a session in the cloud", () => {
  // Found on disk, not listed by hand, so a new route without withAuth fails this test.
  const API_DIR = path.join(import.meta.dirname, "..", "src", "app", "api");
  const METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE"];
  const ROUTES = fs
    .globSync("**/route.ts", { cwd: API_DIR })
    .flatMap((file) => {
      const mod = `@/app/api/${file.replace(/\.ts$/, "")}`;
      const source = fs.readFileSync(path.join(API_DIR, file), "utf8");
      return METHODS.filter((m) => new RegExp(`export (const|async function|function) ${m}\\b`).test(source)).map(
        (m) => [mod, m] as const,
      );
    })
    .sort();

  it("finds every route file", () => {
    expect(ROUTES.length).toBeGreaterThanOrEqual(8);
    expect(ROUTES).toContainEqual(["@/app/api/chat/route", "POST"]);
    expect(ROUTES).toContainEqual(["@/app/api/drafts/[id]/photo/route", "GET"]);
  });

  it("answers 401 to a request without a session, for each route", async () => {
    vi.stubEnv("CLOSET_CLOUD", "1");
    vi.doMock("@/lib/supabaseServer", () => ({
      supabaseServer: async () => ({ auth: { getClaims: async () => ({ data: null, error: null }) } }),
    }));
    try {
      for (const [mod, method] of ROUTES) {
        const route = (await import(mod)) as Record<string, (req: Request, ctx: unknown) => Promise<Response>>;
        const res = await route[method](new Request("http://x/api", { method }), {
          params: Promise.resolve({ id: "1", file: "x" }),
        });
        expect([mod, res.status]).toEqual([mod, 401]);
      }
    } finally {
      vi.doUnmock("@/lib/supabaseServer");
    }
  });
});
