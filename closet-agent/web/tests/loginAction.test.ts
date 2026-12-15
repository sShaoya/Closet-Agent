// Sign-in and sign-out server actions (app/login/actions.ts), with Supabase Auth faked.
import { beforeEach, describe, expect, it, vi } from "vitest";

const auth = { signInWithPassword: vi.fn(), signOut: vi.fn() };
vi.mock("@/lib/supabaseServer", () => ({ supabaseServer: async () => ({ auth }) }));
const redirect = vi.fn((to: string) => {
  throw new Error(`NEXT_REDIRECT ${to}`); // like Next's redirect(): it never returns
});
vi.mock("next/navigation", () => ({ redirect: (to: string) => redirect(to) }));

const { signIn, signOut } = await import("@/app/login/actions");

const form = (email: string, password: string) => {
  const f = new FormData();
  f.set("email", email);
  f.set("password", password);
  return f;
};

beforeEach(() => {
  vi.clearAllMocks();
});

describe("signIn", () => {
  it("says 'Wrong email or password.' and stays when Supabase refuses", async () => {
    auth.signInWithPassword.mockResolvedValue({ data: {}, error: { message: "Invalid login credentials" } });
    expect(await signIn(undefined, form("me@x.com", "nope"))).toEqual({ error: "Wrong email or password." });
    expect(auth.signInWithPassword).toHaveBeenCalledWith({ email: "me@x.com", password: "nope" });
    expect(redirect).not.toHaveBeenCalled();
  });

  it("opens the Chat page when the email and password are right", async () => {
    auth.signInWithPassword.mockResolvedValue({ data: { user: { id: "u1" } }, error: null });
    await expect(signIn(undefined, form("me@x.com", "right"))).rejects.toThrow("NEXT_REDIRECT /");
    expect(redirect).toHaveBeenCalledWith("/");
  });

  it("asks for both fields without calling Supabase when one is empty", async () => {
    expect(await signIn(undefined, form("", "x"))).toEqual({ error: "Wrong email or password." });
    expect(auth.signInWithPassword).not.toHaveBeenCalled();
  });
});

describe("signOut", () => {
  it("ends the session and shows the sign-in page", async () => {
    auth.signOut.mockResolvedValue({ error: null });
    await expect(signOut()).rejects.toThrow("NEXT_REDIRECT /login");
    expect(auth.signOut).toHaveBeenCalled();
  });
});
