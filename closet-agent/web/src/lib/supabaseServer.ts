// Supabase Auth on the server: the session lives in cookies (@supabase/ssr). Cloud only (see lib/cloudConfig.ts).
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

/** A Supabase client for Server Components, Server Actions and Route Handlers, reading/writing the session cookies. */
export async function supabaseServer() {
  const store = await cookies();
  return createServerClient(process.env.SUPABASE_URL!, process.env.SUPABASE_PUBLISHABLE_KEY!, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try {
          for (const { name, value, options } of list) store.set(name, value, options);
        } catch {
          // Server Components can't set cookies; the proxy refreshes the session instead.
        }
      },
    },
  });
}
