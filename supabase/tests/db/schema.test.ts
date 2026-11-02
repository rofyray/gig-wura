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
    "data_rights_requests",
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
it("publishes only the three V1 realtime tables", async () => {
  const tables = await sql<
    { tablename: string }[]
  >`select tablename from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' order by tablename`;
  expect(tables.map((row) => row.tablename)).toEqual([
    "messages",
    "milestones",
    "notifications",
  ]);
});
it("provides the V1 browse, inbox, money and operational queue indexes", async () => {
  const indexes = await sql<
    { tablename: string; indexdef: string }[]
  >`select tablename,indexdef from pg_indexes where schemaname='public'`;
  const required: [string, string[], string?][] = [
    ["services", ["status", "category_id", "published_at"]],
    ["services", ["status", "subcategory_id", "min_price_pesewas"]],
    ["services", ["freelancer_id", "status"]],
    ["services", ["search"], "gin"],
    ["services", ["title", "gin_trgm_ops"], "gin"],
    ["freelancer_profiles", ["published", "ranking_score"]],
    ["freelancer_profiles", ["category_ids"], "gin"],
    ["freelancer_profiles", ["skills"], "gin"],
    ["freelancer_profiles", ["search"], "gin"],
    ["freelancer_profiles", ["handle", "gin_trgm_ops"], "gin"],
    ["jobs", ["status", "visibility", "category_id", "published_at"]],
    ["jobs", ["client_id", "created_at"]],
    ["jobs", ["search"], "gin"],
    ["proposals", ["job_id", "status", "created_at"]],
    ["proposals", ["freelancer_id", "created_at"]],
    ["contracts", ["client_id", "updated_at"]],
    ["contracts", ["freelancer_id", "updated_at"]],
    ["milestones", ["contract_id", "seq"]],
    ["milestones", ["state"]],
    ["scheduled_tasks", ["status", "run_at", "WHERE", "pending"]],
    ["payouts", ["user_id", "created_at"]],
    ["payouts", ["status", "created_at"]],
    ["payments", ["contract_id", "created_at"]],
    ["payments", ["reference", "UNIQUE"]],
    ["conversations", ["user_a", "updated_at"]],
    ["conversations", ["user_b", "updated_at"]],
    ["messages", ["conversation_id", "created_at"]],
    ["notifications", ["user_id", "created_at", "WHERE", "read_at IS NULL"]],
    ["reviews", ["reviewee_id", "status", "published_at"]],
    ["disputes", ["state", "target_decision_at"]],
    ["reports", ["status", "created_at"]],
    ["concierge_requests", ["status", "created_at"]],
  ];
  for (const [table, fragments, method = "btree"] of required) {
    expect(
      indexes.some(
        (index) =>
          index.tablename === table &&
          index.indexdef.includes(`USING ${method}`) &&
          fragments.every((fragment) => index.indexdef.includes(fragment)),
      ),
      `${table}: ${fragments.join(", ")}`,
    ).toBe(true);
  }
});
it("keeps every SQL enum in parity with shared types", async () => {
  const rows = await sql<
    { name: string; values: string[] }[]
  >`select typname as name,array_agg(enumlabel order by enumsortorder)::text[] as values from pg_enum join pg_type on pg_type.oid=enumtypid join pg_namespace n on n.oid=typnamespace where n.nspname='public' group by typname`;
  for (const row of rows)
    // Additive PostgreSQL enum migrations append labels; domain types use string
    // membership, never PostgreSQL enum ordering. Compare the complete value sets.
    expect([...row.values].sort(), row.name).toEqual(
      [...enums[row.name as keyof typeof enums]].sort(),
    );
  expect(rows.length).toBe(Object.keys(enums).length - 2);
});
