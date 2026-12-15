// Who may use the app. In the cloud: only a signed-in user (Supabase Auth). On local runs: sign-in is off.
import { isCloud } from "@/lib/cloudConfig";

export type SessionUser = { id: string };

/** The signed-in user, or null. Always the "local" user on local runs. */
export async function currentUser(): Promise<SessionUser | null> {
  if (!isCloud()) return { id: "local" };
  const { supabaseServer } = await import("@/lib/supabaseServer");
  const { data } = await (await supabaseServer()).auth.getClaims(); // verifies the session token's signature
  return data?.claims.sub ? { id: data.claims.sub } : null;
}

/** Wrap a route handler: without a signed-in user, answer 401 and don't run it. */
export function withAuth<A extends unknown[]>(
  handler: (...args: A) => Promise<Response>,
  getUser: () => Promise<SessionUser | null> = currentUser,
): (...args: A) => Promise<Response> {
  return async (...args) => ((await getUser()) ? handler(...args) : Response.json({ error: "Not signed in" }, { status: 401 }));
}

export type AccessDecision = { action: "next" } | { action: "redirect"; to: string } | { action: "unauthorized" };

/** What the proxy does with a request: pages without a session go to /login, APIs without one get 401. */
export function accessDecision(pathname: string, isCloudRun: boolean, isSignedIn: boolean): AccessDecision {
  if (!isCloudRun || isSignedIn || pathname === "/login") return { action: "next" };
  if (pathname === "/api" || pathname.startsWith("/api/")) return { action: "unauthorized" };
  return { action: "redirect", to: "/login" };
}
