import { randomUUID } from "node:crypto";
import { afterAll, expect, it } from "vitest";
import { testDatabase } from "./client";

const sql = testDatabase();
afterAll(() => sql.end());

it("supports incomplete client drafts and held duplicate payout methods without losing history", async () => {
  const rollback = new Error("rollback fixture");
  await expect(
    sql.begin(async (tx) => {
      const owner = randomUUID();
      const other = randomUUID();
      for (const id of [owner, other]) {
        await tx.unsafe("insert into auth.users(id,email) values($1,$2)", [
          id,
          `${id}@example.test`,
        ]);
        await tx.unsafe(
          "insert into public.client_profiles(user_id) values($1)",
          [id],
        );
      }
      const [draft] = await tx.unsafe(
        "select entity_type,region from public.client_profiles where user_id=$1",
        [owner],
      );
      expect(draft).toMatchObject({ entity_type: null, region: null });
      const insert = (id: string, held: boolean) =>
        tx.unsafe(
          `insert into public.payout_methods(user_id,type,bank_code,account_number_masked,account_number_hash,account_name,recipient_code,held_for_review) values($1,'mobile_money','MTN','*****1234',$2,'Test Account','RCP_TEST',$3) returning id`,
          [id, owner, held],
        );
      const [original] = await insert(owner, false);
      expect(original?.id).toBeTruthy();
      const [duplicate] = await insert(other, true);
      expect(duplicate?.id).toBeTruthy();
      await expect(
        tx.savepoint((sp) =>
          sp.unsafe(
            `insert into public.payout_methods(user_id,type,bank_code,account_number_masked,account_number_hash,account_name,recipient_code) values($1,'mobile_money','MTN','*****1234',$2,'Test Account','RCP_TEST')`,
            [owner, owner],
          ),
        ),
      ).rejects.toMatchObject({ code: "23505" });
      await tx.unsafe(
        "update public.payout_methods set deleted_at=now() where id=$1",
        [original!.id],
      );
      await insert(owner, false);
      const [count] = await tx.unsafe(
        "select count(*)::int as count from public.payout_methods where user_id=$1",
        [owner],
      );
      expect(count?.count).toBe(2);
      throw rollback;
    }),
  ).rejects.toBe(rollback);
});

it("restricts receipt number issuance to the server role", async () => {
  const [row] =
    await sql`select has_sequence_privilege('anon','public.receipt_seq','USAGE') as anon, has_sequence_privilege('authenticated','public.receipt_seq','USAGE') as authenticated, has_sequence_privilege('service_role','public.receipt_seq','USAGE') as service`;
  expect(row).toEqual({ anon: false, authenticated: false, service: true });
});
