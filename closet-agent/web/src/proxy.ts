// Runs before every page and API request (Next.js Proxy). In the cloud: keeps the Supabase session cookie fresh,
// sends visitors without a session to /login, and answers 401 to API calls without one. Local runs: does nothing.
// (Each API route also checks the session itself: lib/auth.ts withAuth.)
import { createServerClient } from "@supabase/ssr";
import { type NextRequest, NextResponse } from "next/server";
import { accessDecision } from "@/lib/auth";
import { isCloud } from "@/lib/cloudConfig";

export async function proxy(request: NextRequest) {
  if (!isCloud()) return NextResponse.next();

  let response = NextResponse.next({ request });
  const supabase = createServerClient(process.env.SUPABASE_URL!, process.env.SUPABASE_PUBLISHABLE_KEY!, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        for (const { name, value } of list) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of list) response.cookies.set(name, value, options);
      },
    },
  });
  const { data } = await supabase.auth.getClaims(); // also refreshes an expired session (setAll above)

  const decision = accessDecision(request.nextUrl.pathname, true, Boolean(data?.claims.sub));
  if (decision.action === "unauthorized") return Response.json({ error: "Not signed in" }, { status: 401 });
  if (decision.action === "redirect") return NextResponse.redirect(new URL(decision.to, request.url));
  return response;
}

export const config = {
  // Everything except Next's static files and the icon.
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
