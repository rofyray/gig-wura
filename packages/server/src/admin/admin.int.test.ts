import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { z } from "zod";
import { eq, sql } from "drizzle-orm";
import {
  createDatabase,
  users,
  auditLogs,
  platformConfig,
  platformConfigHistory,
  categories,
  templates,
  subcategories,
  type Transaction,
} from "@gigwura/db";
import { localClients } from "../../../../supabase/tests/rls/harness";
import { withAuthContext, type AuthContext } from "../auth/context";
import { adminAction } from "./action";
import { createConfigActions, configValues } from "./config";
import { taxonomySchema, createTaxonomyActions } from "./taxonomy";
import { createAdminUsers } from "./users";
import { listAudit } from "./audit";
const url = process.env.DATABASE_URL;
if (!url || !["localhost", "127.0.0.1"].includes(new URL(url).hostname))
  throw new Error("Local admin tests only");
const connection = createDatabase(url),
  clients = localClients();
let id: string;
const rollback = new Error("test rollback");
function context(scopes: string[] = ["super"]): AuthContext {
  return {
    userId: id,
    sessionId: randomUUID(),
    amr: [],
    emailVerified: true,
    phoneVerified: false,
    appMetadata: scopes.length ? { role: "admin", admin_scopes: scopes } : {},
  };
}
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
beforeAll(async () => {
  const user = await clients.actor();
  id = user.id;
  await user.client.auth.signOut();
});
afterAll(async () => {
  await clients.admin.auth.admin.deleteUser(id);
  await connection.close();
});
describe("admin transactional services", () => {
  it("updates real baseline templates while preserving structural slugs", () =>
    rolledBack((tx) =>
      withAuthContext(context(), async () => {
        const baseline = await tx.select().from(templates);
        expect(baseline.length).toBeGreaterThanOrEqual(104);
        for (const row of baseline)
          expect(
            taxonomySchema.safeParse({
              kind: "template",
              id: row.id,
              templateKind: row.kind,
              subcategoryId: row.subcategoryId,
              titleKey: row.titleKey,
              body: row.body,
              reason: "validate baseline template",
            }).success,
          ).toBe(true);
        const row = baseline[0]!;
        await createTaxonomyActions(tx).save(id, {
          kind: "template",
          id: row.id,
          templateKind: row.kind,
          subcategoryId: row.subcategoryId,
          titleKey: `${row.titleKey}.updated`,
          body: row.body,
          reason: "update baseline template",
        });
        const [updated] = await tx
          .select()
          .from(templates)
          .where(eq(templates.id, row.id));
        expect(updated!.body).toEqual(row.body);
        expect(updated!.titleKey).toBe(`${row.titleKey}.updated`);
      }),
    ));
  it("accepts blank GET controls and independently filters audit actor, action, target and day", () =>
    rolledBack((tx) =>
      withAuthContext(context(), async () => {
        const target = randomUUID(),
          otherTarget = randomUUID(),
          action = `test.${randomUUID()}`;
        await tx.insert(auditLogs).values([
          {
            actorId: id,
            scopes: ["super"],
            action,
            targetTable: "users",
            targetId: target,
            reason: "audit filter fixture",
            createdAt: new Date("2001-01-01T12:00:00Z"),
          },
          {
            actorId: id,
            scopes: ["super"],
            action: `${action}.other`,
            targetTable: "users",
            targetId: otherTarget,
            reason: "audit filter fixture",
            createdAt: new Date("2001-01-02T12:00:00Z"),
          },
        ]);
        const blank = { actor: "", action: "", target: "", from: "", to: "" };
        expect(await listAudit(id, { ...blank, action }, tx)).toHaveLength(1);
        expect(await listAudit(id, { ...blank, actor: id }, tx)).toHaveLength(
          2,
        );
        expect(await listAudit(id, { ...blank, target }, tx)).toHaveLength(1);
        expect(
          await listAudit(
            id,
            { ...blank, from: "2001-01-01", to: "2001-01-01" },
            tx,
          ),
        ).toHaveLength(1);
        await expect(
          listAudit(id, { ...blank, actor: "invalid" }, tx),
        ).rejects.toThrow();
      }),
    ));

  it("keeps 5k-user search and 10k-row audit pagination under one second", async () => {
    const prefix = `admin-perf-${randomUUID()}`;
    try {
      await connection.db.transaction(async (tx) => {
        await tx.execute(
          sql`insert into auth.users(id,email,raw_user_meta_data,raw_app_meta_data) select gen_random_uuid(),${prefix}||'-'||n||'@example.test',jsonb_build_object('display_name',${prefix}||'-'||n),'{}'::jsonb from generate_series(1,5000) n`,
        );
        await tx.execute(sql`set local role service_role`);
        await tx.execute(
          sql`insert into public.audit_logs(actor_id,scopes,action,target_table,target_id,reason) select ${id}::uuid,array['super'],${prefix},'users',${id},'performance fixture' from generate_series(1,10000)`,
        );
        await withAuthContext(context(), async () => {
          const searchStart = performance.now();
          const rows = await createAdminUsers(tx).search(id, { query: prefix });
          const searchMs = performance.now() - searchStart;
          expect(rows).toHaveLength(26);
          expect(searchMs).toBeLessThan(1000);
          const auditStart = performance.now();
          const audit = await listAudit(id, { action: prefix }, tx);
          const auditMs = performance.now() - auditStart;
          expect(audit).toHaveLength(51);
          expect(auditMs).toBeLessThan(1000);
          console.log(
            JSON.stringify({
              adminSearchMs: Math.round(searchMs),
              adminAuditMs: Math.round(auditMs),
            }),
          );
        });
        throw rollback;
      });
    } catch (error) {
      if (error !== rollback) throw error;
    }
  });

  it("rejects unverified, ordinary, and insufficient-scope callers without mutation", () =>
    rolledBack(async (tx) => {
      let executed = false;
      const act = adminAction(
        "super",
        z.object({}),
        () => {
          executed = true;
          return Promise.resolve({
            result: true,
            audit: { action: "test.denial", target: { table: "users", id } },
          });
        },
        { db: tx },
      );
      await expect(act(id, {})).rejects.toMatchObject({
        code: "UNAUTHENTICATED",
      });
      for (const scopes of [[], ["support"], ["finance"], ["moderation"]])
        await withAuthContext(context(scopes), () =>
          expect(
            act(id, {
              user_metadata: { role: "admin", admin_scopes: ["super"] },
            }),
          ).rejects.toMatchObject({ code: "FORBIDDEN" }),
        );
      expect(executed).toBe(false);
      await tx
        .update(users)
        .set({ status: "suspended" })
        .where(eq(users.id, id));
      await withAuthContext(context(), () =>
        expect(act(id, {})).rejects.toMatchObject({ code: "FORBIDDEN" }),
      );
    }));
  it("rolls back the mutation if its audit cannot be written", () =>
    rolledBack(async (tx) => {
      const act = adminAction(
        "super",
        z.object({}),
        async (_, { tx }) => {
          await tx
            .update(users)
            .set({ displayName: "Should roll back" })
            .where(eq(users.id, id));
          return {
            result: true,
            audit: {
              action: "test.rollback",
              target: { table: "users", id },
              after: {},
            },
          };
        },
        { db: tx },
      );
      const failing = adminAction(
        "super",
        z.object({}),
        async (_, { tx }) => {
          await tx
            .update(users)
            .set({ displayName: "Should roll back" })
            .where(eq(users.id, id));
          return {
            result: true,
            audit: {
              action: "test.failure",
              target: { table: "users", id: null! },
            },
          };
        },
        { db: tx },
      );
      await withAuthContext(context(), () =>
        expect(failing(id, {})).rejects.toThrow(),
      );
      const [user] = await tx.select().from(users).where(eq(users.id, id));
      expect(user!.displayName).not.toBe("Should roll back");
      await withAuthContext(context(), () => act(id, {}));
      const rows = await tx
        .select()
        .from(auditLogs)
        .where(eq(auditLogs.action, "test.rollback"));
      expect(rows).toHaveLength(1);
    }));
  it("validates reasons and versions, creates atomic config history and restores a new version", () =>
    rolledBack((tx) =>
      withAuthContext(context(), async () => {
        const [initial] = await tx
          .select()
          .from(platformConfig)
          .where(eq(platformConfig.id, 1));
        const config = configValues(initial!);
        const actions = createConfigActions(tx);
        await expect(
          actions.save(id, {
            config,
            expectedVersion: initial!.version,
            reason: "short",
          }),
        ).rejects.toMatchObject({ code: "VALIDATION" });
        await expect(
          actions.save(id, {
            config: { ...config, platformFeeBps: 3001 },
            expectedVersion: initial!.version,
            reason: "test config validation",
          }),
        ).rejects.toMatchObject({ code: "VALIDATION" });
        const saved = await actions.save(id, {
          config: { ...config, platformFeeBps: 1100 },
          expectedVersion: initial!.version,
          reason: "test config versioning",
        });
        expect(saved.version).toBe(initial!.version + 1);
        await expect(
          actions.save(id, {
            config,
            expectedVersion: initial!.version,
            reason: "stale config version",
          }),
        ).rejects.toMatchObject({ code: "VALIDATION" });
        const restored = await actions.restore(id, {
          version: initial!.version,
          expectedVersion: saved.version,
          reason: "restore prior config",
        });
        expect(restored.version).toBe(saved.version + 1);
        expect(restored.platformFeeBps).toBe(config.platformFeeBps);
        const history = await tx
          .select()
          .from(platformConfigHistory)
          .where(eq(platformConfigHistory.version, saved.version));
        expect(history).toHaveLength(1);
        const audit = await tx
          .select()
          .from(auditLogs)
          .where(eq(auditLogs.actorId, id));
        expect(audit).toHaveLength(2);
      }),
    ));
  it("enforces taxonomy scope, copy keys and persists ordering, restrictions and archive", () =>
    rolledBack((tx) =>
      withAuthContext(context(), async () => {
        const actions = createTaxonomyActions(tx),
          categoryId = `admin-${randomUUID()}`,
          subId = `admin-${randomUUID()}`;
        const category = {
          kind: "category",
          id: categoryId,
          slug: categoryId,
          nameKey: "admin.test.name",
          descriptionKey: "admin.test.description",
          icon: "briefcase",
          sortOrder: 7,
          reason: "create test category",
        };
        await actions.save(id, category);
        await actions.save(id, {
          kind: "subcategory",
          id: subId,
          slug: subId,
          categoryId,
          nameKey: "admin.test.subcategory",
          sortOrder: 9,
          restrictedTo: "verified_id",
          archived: true,
          reason: "archive test category",
        });
        const [row] = await tx
          .select()
          .from(subcategories)
          .where(eq(subcategories.id, subId));
        expect(row).toMatchObject({
          sortOrder: 9,
          archived: true,
          restrictedTo: "verified_id",
        });
        await expect(
          actions.remove(id, {
            kind: "category",
            id: categoryId,
            reason: "remove used category",
          }),
        ).rejects.toThrow();
        await actions.remove(id, {
          kind: "subcategory",
          id: subId,
          reason: "remove unused subcategory",
        });
        await actions.remove(id, {
          kind: "category",
          id: categoryId,
          reason: "remove unused category",
        });
        expect(
          await tx
            .select()
            .from(categories)
            .where(eq(categories.id, categoryId)),
        ).toHaveLength(0);
      }),
    ));
  it("returns safe user projections and writes notes with redacted audit", () =>
    rolledBack((tx) =>
      withAuthContext(context(), async () => {
        const service = createAdminUsers(tx);
        await service.addNote(id, {
          userId: id,
          body: "private note client@example.test",
        });
        const detail = await service.detail(id, id);
        expect(detail.notes).toHaveLength(1);
        expect(JSON.stringify(detail.profile)).not.toMatch(
          /phone|email|card|accountNumber/i,
        );
        const rows = await tx
          .select()
          .from(auditLogs)
          .where(eq(auditLogs.actorId, id));
        expect(JSON.stringify(rows)).not.toContain("client@example.test");
        expect(await service.search(id, { query: id })).toHaveLength(1);
      }),
    ));
});
