import { it, expect, afterAll } from "vitest";
import { readFile } from "node:fs/promises";
import * as enums from "../../../packages/shared/src/enums";
import manifest from "../../../packages/db/schema-manifest.json";
import { testDatabase } from "./client";
const sql = testDatabase();
afterAll(() => sql.end());
it("contains every PRD table with RLS enabled", async () => {
  const rows = await sql<
    { name: string; rls: boolean }[]
  >`select relname as name,relrowsecurity as rls from pg_class join pg_namespace on pg_namespace.oid=relnamespace where nspname='public' and relkind='r'`;
  for (const name of Object.keys(manifest)) {
    const row = rows.find((r) => r.name === name);
    expect(row, name).toBeDefined();
    expect(row?.rls, name).toBe(true);
  }
  const doc = await readFile("docs/prd/03-data-model.md", "utf8");
  const documented = [
    ...doc
      .split("## 2. Tables")[1]!
      .split("## 3. State machines")[0]!
      .matchAll(/\*\*`([a-z_]+)`\*\*|^\| `([a-z_]+)`/gm),
  ]
    .map((m) => m[1] ?? m[2])
    .filter((name) => name !== "wallets");
  for (const name of documented) expect(manifest).toHaveProperty(name!);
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
