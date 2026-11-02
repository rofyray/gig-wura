import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { sql, eq } from "drizzle-orm";
import { createDatabase, auditLogs, type Transaction } from "@gigwura/db";
import { localClients } from "../../../../supabase/tests/rls/harness";
import { withAuthContext } from "../auth/context";
import { createAdminManagement } from "./management";
const url = process.env.DATABASE_URL;
if (!url || !["localhost", "127.0.0.1"].includes(new URL(url).hostname))
  throw new Error("Local admin tests only");
const connection = createDatabase(url),
  clients = localClients();
const ids: string[] = [];
let admin: string, target: string;
const rollback = new Error("test rollback");
async function rolledBack(run: (tx: Transaction) => Promise<void>) {
  try {
    await connection.db.transaction(async (tx) => {
      await tx.execute(sql`set local role service_role`);
      await run(tx);
      throw rollback;
    });
  } catch (error) {
    if (error !== rollback) throw error;
  }
}
function asAdmin<T>(run: () => T) {
  return withAuthContext(
    {
      userId: admin,
      sessionId: randomUUID(),
      amr: [],
      emailVerified: true,
      phoneVerified: false,
      appMetadata: { role: "admin", admin_scopes: ["super"] },
    },
    run,
  );
}
beforeAll(async () => {
  for (let i = 0; i < 2; i++) {
    const actor = await clients.actor();
    ids.push(actor.id);
    await actor.client.auth.signOut();
  }
  admin = ids[0]!;
  target = ids[1]!;
  await clients.admin.auth.admin.updateUserById(admin, {
    app_metadata: { role: "admin", admin_scopes: ["super"], retained: true },
  });
});
afterAll(async () => {
  for (const id of ids) await clients.admin.auth.admin.deleteUser(id);
  await connection.close();
});
describe("private admin management", () => {
  // Enable only in an isolated local database without other super-admin fixtures.
  it.skipIf(process.env.ADMIN_ISOLATED_TESTS !== "1")(
    "prevents removal of the last active super scope",
    () =>
      rolledBack((tx) =>
        asAdmin(async () => {
          const service = createAdminManagement(tx);
          const supers = (await service.list(admin)).filter((row) =>
            row.scopes.includes("super"),
          );
          expect(supers.map((row) => row.id)).toEqual([admin]);
          await expect(
            service.setScopes(admin, {
              userId: admin,
              scopes: ["support"],
              reason: "attempt last super revocation",
            }),
          ).rejects.toThrow();
          expect(
            (await service.list(admin)).find((row) => row.id === admin)?.scopes,
          ).toEqual(["super"]);
        }),
      ),
  );

  it("changes scopes and audits atomically without auth table grants", () =>
    rolledBack((tx) =>
      asAdmin(async () => {
        const service = createAdminManagement(tx);
        await service.setScopes(admin, {
          userId: target,
          scopes: ["support"],
          reason: "grant local test access",
        });
        expect(
          (await service.list(admin)).find((row) => row.id === target)?.scopes,
        ).toEqual(["support"]);
        const audit = await tx
          .select()
          .from(auditLogs)
          .where(eq(auditLogs.actorId, admin));
        expect(audit).toHaveLength(1);
        await expect(
          tx.transaction((t) => t.execute(sql`select id from auth.users`)),
        ).rejects.toThrow();
      }),
    ));
  it("checks current authority inside SQL and rejects public role invocation", () =>
    rolledBack(async (tx) => {
      await expect(
        tx.transaction((t) =>
          t.execute(
            sql`select private.set_admin_scopes(${target}::uuid,${target}::uuid,array['super'])`,
          ),
        ),
      ).rejects.toThrow();
      await expect(
        tx.transaction(async (t) => {
          await t.execute(sql`set local role authenticated`);
          await t.execute(sql`select private.admin_directory(${admin}::uuid)`);
        }),
      ).rejects.toThrow();
    }));
  it("denies null or unknown scopes and keeps notes/audit append-only", () =>
    rolledBack((tx) =>
      asAdmin(async () => {
        for (const scope of [null, ["owner"]])
          await expect(
            tx.transaction((t) =>
              t.execute(
                sql`select private.set_admin_scopes(${admin}::uuid,${target}::uuid,${scope}::text[])`,
              ),
            ),
          ).rejects.toThrow();
        await createAdminManagement(tx).setScopes(admin, {
          userId: target,
          scopes: ["finance"],
          reason: "grant test finance access",
        });
        await expect(
          tx.transaction((t) =>
            t.execute(
              sql`update public.audit_logs set reason='tampered' where actor_id=${admin}::uuid`,
            ),
          ),
        ).rejects.toThrow();
        await expect(
          tx.transaction((t) =>
            t.execute(
              sql`delete from public.audit_logs where actor_id=${admin}::uuid`,
            ),
          ),
        ).rejects.toThrow();
      }),
    ));
});
