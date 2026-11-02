import "server-only";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { getDatabase, type Database, type Transaction } from "@gigwura/db";
import { adminAction } from "./action";
import { adminScopes, requireAdmin } from "./context";
export function createAdminManagement(
  db: Database | Transaction = getDatabase(),
) {
  return {
    async list(adminId: string) {
      await requireAdmin("super", adminId, db);
      return db.execute<{ id: string; email: string; scopes: string[] }>(
        sql`select * from private.admin_directory(${adminId}::uuid)`,
      );
    },
    setScopes: adminAction(
      "super",
      z.strictObject({
        userId: z.uuid(),
        scopes: z.array(z.enum(adminScopes)).max(4),
        reason: z.string().trim().min(10).max(2000),
      }),
      async (input, { adminId, tx }) => {
        const scopes = [...new Set(input.scopes)];
        const [row] = await tx.execute<{ before: unknown }>(
          sql`select private.set_admin_scopes(${adminId}::uuid,${input.userId}::uuid,${sql`array[${sql.join(
            scopes.map((s) => sql`${s}`),
            sql`, `,
          )}]::text[]`}) as before`,
        );
        return {
          result: { userId: input.userId, scopes },
          audit: {
            action: "admin.scopes.update",
            target: { table: "users", id: input.userId },
            before: row?.before,
            after: { scopes },
          },
        };
      },
      { db, requireReason: true },
    ),
  };
}
