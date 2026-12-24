// Sign-in uses Supabase's publishable key in both places that create a client: the proxy (every request) and
// supabaseServer (login, API routes). A wrong setting name would pass the type check (`!` hides undefined).
import { NextRequest } from "next/server";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { proxy } from "@/proxy";
import { supabaseServer } from "@/lib/supabaseServer";

const createServerClient = vi.hoisted(() => vi.fn(() => ({ auth: { getClaims: async () => ({ data: null }) } })));
vi.mock("@supabase/ssr", () => ({ createServerClient }));
vi.mock("next/headers", () => ({ cookies: async () => ({ getAll: () => [], set: () => {} }) }));

const URL_ = "https://proj.supabase.co";

beforeEach(() => {
  createServerClient.mockClear();
  vi.stubEnv("CLOSET_CLOUD", "1");
  vi.stubEnv("SUPABASE_URL", URL_);
  vi.stubEnv("SUPABASE_PUBLISHABLE_KEY", "sb_publishable_test");
  vi.stubEnv("SUPABASE_SECRET_KEY", "sb_secret_test");
});
afterEach(() => vi.unstubAllEnvs());

it("the proxy signs in with the publishable key, never the secret one", async () => {
  await proxy(new NextRequest("https://app.example/wardrobe"));
  expect(createServerClient).toHaveBeenCalledExactlyOnceWith(URL_, "sb_publishable_test", expect.anything());
});

it("supabaseServer signs in with the publishable key, never the secret one", async () => {
  await supabaseServer();
  expect(createServerClient).toHaveBeenCalledExactlyOnceWith(URL_, "sb_publishable_test", expect.anything());
});
