import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import type { Database } from "@gigwura/db/supabase.types";
import { publicSupabaseConfig } from "./config";
export async function createClient() {
  const store = await cookies();
  const { url, key } = publicSupabaseConfig();
  return createServerClient<Database>(url, key, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (items) => {
        try {
          for (const { name, value, options } of items)
            store.set(name, value, options);
        } catch {
          /* Server components cannot write cookies. The proxy refreshes them. */
        }
      },
    },
  });
}
