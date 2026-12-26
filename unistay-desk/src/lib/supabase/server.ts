import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import type { Database } from "@/types/database.generated";
import { publicEnv } from "@/lib/env";
export async function supabaseServer() {
  const jar = await cookies();
  const env = publicEnv();
  return createServerClient<Database>(env.url, env.key, {
    cookieOptions: {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
    },
    cookies: {
      getAll: () => jar.getAll(),
      setAll: (values) => {
        try {
          values.forEach(({ name, value, options }) =>
            jar.set(name, value, {
              ...options,
              httpOnly: true,
              secure: process.env.NODE_ENV === "production",
              sameSite: "lax",
              path: "/",
            }),
          );
        } catch {
          /* Server Component cookies are refreshed by the request proxy. */
        }
      },
    },
  });
}
