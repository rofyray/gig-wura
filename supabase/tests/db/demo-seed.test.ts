import { afterAll, expect, it } from "vitest";
import { readFile } from "node:fs/promises";
import { seedDemo, demoPersonas } from "../../../scripts/seed-demo";
import { testDatabase } from "./client";
const sql = testDatabase();
afterAll(() => sql.end());
it("seeds six local personas and three services idempotently", async () => {
  await seedDemo();
  await seedDemo();
  const rows = await sql<
    { count: number }[]
  >`select count(*)::int as count from public.users where id in ${sql(demoPersonas.map((p) => p.id))}`;
  expect(rows[0]?.count).toBe(6);
  const services = await sql<
    { count: number }[]
  >`select count(*)::int as count from public.services where freelancer_id in ${sql(demoPersonas.map((p) => p.id))}`;
  expect(services[0]?.count).toBe(3);
});
it("seeds two job and two service templates per subcategory with valid catalogue keys", async () => {
  const catalogue: unknown = JSON.parse(
    await readFile("apps/web/messages/en-GH.json", "utf8"),
  );
  const lookup = (key: string) =>
    key
      .split(".")
      .reduce<unknown>(
        (value, part) =>
          value && typeof value === "object"
            ? (value as Record<string, unknown>)[part]
            : undefined,
        catalogue,
      );
  const subcategories = await sql<
    { id: string; restricted_to: string | null; name_key: string }[]
  >`select id,restricted_to,name_key from public.subcategories where not archived`;
  expect(subcategories.length).toBe(26);
  expect(
    subcategories.find((row) => row.id === "statutory-audit")?.restricted_to,
  ).toBe("icag_practising");
  const templates = await sql<
    {
      subcategory_id: string;
      kind: string;
      title_key: string;
      body: { descriptionKey: string };
    }[]
  >`select subcategory_id,kind,title_key,body from public.templates`;
  for (const subcategory of subcategories) {
    expect(typeof lookup(subcategory.name_key)).toBe("string");
    for (const kind of ["job", "service"])
      expect(
        templates.filter(
          (row) => row.subcategory_id === subcategory.id && row.kind === kind,
        ),
      ).toHaveLength(2);
  }
  for (const template of templates) {
    expect(typeof lookup(template.title_key)).toBe("string");
    expect(typeof lookup(template.body.descriptionKey)).toBe("string");
  }
});
