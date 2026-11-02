import { randomUUID } from "node:crypto";
import { afterAll, expect, it } from "vitest";
import { testDatabase } from "./client";

const sql = testDatabase();
afterAll(() => sql.end());

it("allows draft handle edits and freezes handles after submission", async () => {
  const id = randomUUID();
  const rollback = new Error("rollback fixture");
  await expect(
    sql.begin(async (tx) => {
      await tx.unsafe("insert into auth.users(id,email) values($1,$2)", [
        id,
        `${id}@example.test`,
      ]);
      await tx.unsafe(
        "insert into public.freelancer_profiles(user_id,handle) values($1,$2)",
        [id, `test-${id.slice(0, 8)}`],
      );
      for (const status of ["draft", "changes_requested"]) {
        await tx.unsafe(
          "update public.freelancer_profiles set application_status=$1 where user_id=$2",
          [status, id],
        );
        await tx.unsafe(
          "update public.freelancer_profiles set handle=$1 where user_id=$2",
          [`test-${randomUUID().slice(0, 8)}`, id],
        );
      }
      for (const status of ["submitted", "approved", "rejected"]) {
        await tx.unsafe(
          "update public.freelancer_profiles set application_status=$1 where user_id=$2",
          [status, id],
        );
        await expect(
          tx.savepoint((savepoint) =>
            savepoint.unsafe(
              "update public.freelancer_profiles set handle=$1 where user_id=$2",
              [`test-${randomUUID().slice(0, 8)}`, id],
            ),
          ),
        ).rejects.toMatchObject({ message: "HANDLE_LOCKED" });
        // Other profile edits remain possible; only the handle is immutable.
        await tx.unsafe(
          "update public.freelancer_profiles set headline='Updated headline' where user_id=$1",
          [id],
        );
      }
      throw rollback;
    }),
  ).rejects.toBe(rollback);
});

it("caps each portfolio at twelve items without blocking edits to existing items", async () => {
  const id = randomUUID();
  const rollback = new Error("rollback fixture");
  await expect(
    sql.begin(async (tx) => {
      await tx.unsafe("insert into auth.users(id,email) values($1,$2)", [
        id,
        `${id}@example.test`,
      ]);
      await tx.unsafe(
        "insert into public.freelancer_profiles(user_id,handle) values($1,$2)",
        [id, `test-${id.slice(0, 8)}`],
      );
      await tx.unsafe(
        "insert into public.portfolio_items(user_id,title) select $1,'Item '||n from generate_series(1,12) n",
        [id],
      );
      await expect(
        tx.savepoint((savepoint) =>
          savepoint.unsafe(
            "insert into public.portfolio_items(user_id,title) values($1,'Thirteenth')",
            [id],
          ),
        ),
      ).rejects.toMatchObject({ message: "PORTFOLIO_LIMIT" });
      await tx.unsafe(
        "update public.portfolio_items set title='Updated item' where user_id=$1",
        [id],
      );
      const [count] = await tx.unsafe<{ total: string }[]>(
        "select count(*) as total from public.portfolio_items where user_id=$1",
        [id],
      );
      expect(count?.total).toBe("12");
      throw rollback;
    }),
  ).rejects.toBe(rollback);
});

it("snapshots the previous config and increments its version atomically", async () => {
  const rollback = new Error("rollback fixture");
  await expect(
    sql.begin(async (tx) => {
      const [before] = await tx.unsafe<
        { snapshot: Record<string, unknown>; version: number }[]
      >(
        "select to_jsonb(c) as snapshot,version from public.platform_config c where id=1 for update",
      );
      expect(before).toBeDefined();
      const [after] = await tx.unsafe<{ version: number }[]>(
        "update public.platform_config set platform_fee_bps=999 returning version",
      );
      expect(after?.version).toBe(before!.version + 1);
      const [history] = await tx.unsafe<
        { snapshot: Record<string, unknown> }[]
      >(
        "select snapshot from public.platform_config_history where version=$1",
        [before!.version],
      );
      expect(history?.snapshot).toEqual(before!.snapshot);
      throw rollback;
    }),
  ).rejects.toBe(rollback);
});

it("serializes competing inserts for the final portfolio slot", async () => {
  const id = randomUUID();
  try {
    await sql`insert into auth.users(id,email) values(${id},${`${id}@example.test`})`;
    await sql`insert into public.freelancer_profiles(user_id,handle) values(${id},${`race-${id.slice(0, 8)}`})`;
    await sql`insert into public.portfolio_items(user_id,title) select ${id},'Item '||n from generate_series(1,11) n`;
    const outcomes = await Promise.allSettled([
      sql`insert into public.portfolio_items(user_id,title) values(${id},'Candidate A')`,
      sql`insert into public.portfolio_items(user_id,title) values(${id},'Candidate B')`,
    ]);
    expect(
      outcomes.filter((result) => result.status === "fulfilled"),
    ).toHaveLength(1);
    const rejected = outcomes.find((result) => result.status === "rejected");
    expect(rejected?.status === "rejected" && rejected.reason).toMatchObject({
      message: "PORTFOLIO_LIMIT",
    });
    expect(
      (
        await sql`select count(*) as total from public.portfolio_items where user_id=${id}`
      )[0]?.total,
    ).toBe("12");
  } finally {
    await sql`delete from public.portfolio_items where user_id=${id}`;
    await sql`delete from public.freelancer_profiles where user_id=${id}`;
    await sql`delete from public.users where id=${id}`;
    await sql`delete from auth.users where id=${id}`;
  }
});

it("refreshes search and timestamps when editable profile fields change", async () => {
  const id = randomUUID();
  const rollback = new Error("rollback fixture");
  await expect(
    sql.begin(async (tx) => {
      await tx.unsafe("insert into auth.users(id,email) values($1,$2)", [
        id,
        `${id}@example.test`,
      ]);
      await tx.unsafe(
        "insert into public.freelancer_profiles(user_id,handle,headline,updated_at) values($1,$2,'Bookkeeper','2000-01-01')",
        [id, `search-${id.slice(0, 8)}`],
      );
      await tx.unsafe(
        "update public.freelancer_profiles set headline='Payroll specialist',skills=array['reconciliation'] where user_id=$1",
        [id],
      );
      const [row] = await tx.unsafe<{ matches: boolean; refreshed: boolean }[]>(
        "select search @@ plainto_tsquery('simple','payroll reconciliation') as matches, updated_at > '2000-01-01'::timestamptz as refreshed from public.freelancer_profiles where user_id=$1",
        [id],
      );
      expect(row).toEqual({ matches: true, refreshed: true });
      throw rollback;
    }),
  ).rejects.toBe(rollback);
});
