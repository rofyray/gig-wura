import "server-only";
import type { Transaction } from "@gigwura/db";
import { createUserServices } from "@gigwura/server/users/index";
import { createAdminClient } from "../../lib/supabase/admin";
export function userServices(tx: Transaction) {
  return createUserServices(tx, {
    async listApplicationAdmins() {
      const client = createAdminClient();
      const ids: string[] = [];
      for (let page = 1; ; page++) {
        const { data, error } = await client.auth.admin.listUsers({
          page,
          perPage: 1000,
        });
        if (error) throw new Error("Admin directory unavailable");
        for (const user of data.users) {
          const scopes: unknown = user.app_metadata.admin_scopes;
          if (
            user.app_metadata.role === "admin" &&
            Array.isArray(scopes) &&
            (scopes.includes("moderation") || scopes.includes("super"))
          )
            ids.push(user.id);
        }
        if (data.users.length < 1000) break;
      }
      return ids;
    },
  });
}
