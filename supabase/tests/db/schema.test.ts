import { it, expect, afterAll } from "vitest";
import { randomUUID } from "node:crypto";
import * as enums from "../../../packages/shared/src/enums";
import manifest from "../../../packages/db/schema-manifest.json";
import { testDatabase } from "./client";
const sql = testDatabase();
afterAll(() => sql.end());
it("limits the runtime login to explicit service-role access", async () => {
  const [role] = await sql`
    select rolcanlogin, rolsuper, rolinherit, rolcreatedb, rolcreaterole,
      rolreplication, rolbypassrls, rolconfig
    from pg_roles where rolname='gigwura_runtime'`;
  expect(role).toEqual({
    rolcanlogin: true,
    rolsuper: false,
    rolinherit: false,
    rolcreatedb: false,
    rolcreaterole: false,
    rolreplication: false,
    rolbypassrls: false,
    rolconfig: ["role=service_role"],
  });
  const memberships = await sql`
    select parent.rolname, membership.admin_option,
      membership.inherit_option, membership.set_option
    from pg_auth_members membership
    join pg_roles parent on parent.oid=membership.roleid
    join pg_roles member on member.oid=membership.member
    where member.rolname='gigwura_runtime'`;
  expect(memberships).toEqual([
    {
      rolname: "service_role",
      admin_option: false,
      inherit_option: false,
      set_option: true,
    },
  ]);
});
it("indexes application queues by status and submitted time", async () => {
  const rows = await sql<
    { indexdef: string }[]
  >`select indexdef from pg_indexes where schemaname='public' and indexname='freelancer_profiles_application_queue_idx'`;
  expect(rows[0]?.indexdef).toContain("application_status");
  expect(rows[0]?.indexdef).toContain("submitted_at");
});
it("derives an integral JSON price with decimal scale through the real trigger", async () => {
  const id = randomUUID();
  const rollback = new Error("rollback regression fixture");
  await expect(
    sql.begin(async (tx) => {
      await tx.unsafe(
        "insert into auth.users(id,email,raw_user_meta_data) values($1,$2,'{}')",
        [id, `price-${id}@example.test`],
      );
      const tiers =
        '[{"key":"basic","name":"Basic","summary":"Report","price_pesewas":5000.0,"delivery_days":7,"revisions":1,"features":["Report"]}]';
      const rows = await tx.unsafe<{ min_price_pesewas: string }[]>(
        `insert into public.services(freelancer_id,title,category_id,subcategory_id,gallery,tiers) values($1,'Scaled numeric price test','accounting-finance','bookkeeping','[{"path":"example/image.png","kind":"image"}]',$2::text::jsonb) returning min_price_pesewas`,
        [id, tiers],
      );
      expect(rows[0]?.min_price_pesewas).toBe("5000");
      throw rollback;
    }),
  ).rejects.toBe(rollback);
});

it("contains every PRD table with RLS enabled", async () => {
  const rows = await sql<
    { name: string; rls: boolean }[]
  >`select relname as name,relrowsecurity as rls from pg_class join pg_namespace on pg_namespace.oid=relnamespace where nspname='public' and relkind='r'`;
  for (const name of Object.keys(manifest)) {
    const row = rows.find((r) => r.name === name);
    expect(row, name).toBeDefined();
    expect(row?.rls, name).toBe(true);
  }
  // Explicit V1 table contract; verification works without local planning documents.
  const requiredTables = [
    "admin_notes",
    "audit_logs",
    "blocks",
    "categories",
    "clearing_items",
    "client_profiles",
    "concierge_requests",
    "contract_activity",
    "contract_requests",
    "contracts",
    "conversations",
    "credentials",
    "deliveries",
    "disputes",
    "freelancer_profiles",
    "job_invites",
    "jobs",
    "kyc_verifications",
    "ledger_accounts",
    "ledger_postings",
    "ledger_transactions",
    "message_reads",
    "messages",
    "milestones",
    "notification_outbox",
    "notifications",
    "offers",
    "payments",
    "payout_methods",
    "payouts",
    "platform_config",
    "platform_config_history",
    "portfolio_items",
    "proposal_allowances",
    "proposals",
    "rate_limits",
    "receipts",
    "refunds",
    "reports",
    "reviews",
    "safety_events",
    "scheduled_tasks",
    "services",
    "sms_log",
    "step_up_tokens",
    "subcategories",
    "templates",
    "users",
    "webhook_events",
  ];
  expect(Object.keys(manifest).sort()).toEqual(requiredTables);
});
it("contains each declared column", async () => {
  const rows = await sql<
    { table_name: string; column_name: string }[]
  >`select table_name,column_name from information_schema.columns where table_schema='public'`;
  for (const [table, columns] of Object.entries(manifest))
    for (const column of columns)
      expect(
        rows.some((r) => r.table_name === table && r.column_name === column),
        `${table}.${column}`,
      ).toBe(true);
});
it("keeps every SQL enum in parity with shared types", async () => {
  const rows = await sql<
    { name: string; values: string[] }[]
  >`select typname as name,array_agg(enumlabel order by enumsortorder)::text[] as values from pg_enum join pg_type on pg_type.oid=enumtypid join pg_namespace n on n.oid=typnamespace where n.nspname='public' group by typname`;
  for (const row of rows)
    expect(row.values, row.name).toEqual(enums[row.name as keyof typeof enums]);
  expect(rows.length).toBe(Object.keys(enums).length - 2);
});
