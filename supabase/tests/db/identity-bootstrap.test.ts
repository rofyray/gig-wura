import { randomUUID } from "node:crypto";
import { afterAll, expect, it } from "vitest";
import { testDatabase } from "./client";
const sql = testDatabase();
afterAll(() => sql.end());

it("bootstraps phone identities with an E.164 number and a nonempty name", async () => {
  const id = randomUUID();
  const rollback = new Error("rollback fixture");
  await expect(
    sql.begin(async (tx) => {
      await tx.unsafe(
        "insert into auth.users(id,email,phone,raw_user_meta_data) values($1,'','233240000099','{}')",
        [id],
      );
      const [user] = await tx.unsafe<
        { phone_e164: string; display_name: string }[]
      >("select phone_e164, display_name from public.users where id=$1", [id]);
      expect(user?.phone_e164).toBe("+233240000099");
      expect(user?.display_name).toBe("+233240000099");
      throw rollback;
    }),
  ).rejects.toBe(rollback);
});
