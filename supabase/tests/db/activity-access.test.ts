import { randomUUID } from "node:crypto";
import { afterAll, expect, it } from "vitest";
import { testDatabase } from "./client";

const sql = testDatabase();
afterAll(() => sql.end());

it("restricts immutable contract activity to participants without leaving fixture history", async () => {
  const client = randomUUID(),
    freelancer = randomUUID(),
    other = randomUUID();
  const contract = randomUUID(),
    activity = randomUUID();
  const rollback = new Error("rollback immutable fixture");
  await expect(
    sql.begin(async (tx) => {
      for (const id of [client, freelancer, other])
        await tx.unsafe("insert into auth.users(id,email) values($1,$2)", [
          id,
          `${id}@example.test`,
        ]);
      await tx.unsafe(
        "insert into public.contracts(id,client_id,freelancer_id,source,title,type,platform_fee_bps,processing_fee_bps,config_version,client_entity_type) values($1,$2,$3,'custom_offer','Activity access','milestones',1000,195,1,'individual')",
        [contract, client, freelancer],
      );
      await tx.unsafe(
        "insert into public.contract_activity(id,contract_id,type,actor_role) values($1,$2,'contract_created','system')",
        [activity, contract],
      );
      // Exercise the same database role and claims used by PostgREST, inside a rollback.
      await tx.unsafe("set local role authenticated");
      for (const [id, count, metadata] of [
        [client, 1, {}],
        [freelancer, 1, {}],
        [other, 0, {}],
        [other, 0, { role: "admin", admin_scopes: ["super"] }],
      ] as const) {
        await tx.unsafe("select set_config('request.jwt.claims',$1,true)", [
          JSON.stringify({
            sub: id,
            role: "authenticated",
            app_metadata: metadata,
          }),
        ]);
        expect(
          await tx.unsafe(
            "select id from public.contract_activity where id=$1",
            [activity],
          ),
        ).toHaveLength(count);
      }
      await expect(
        tx.savepoint(async (savepoint) => {
          await savepoint.unsafe("set local role anon");
          await savepoint.unsafe(
            "select id from public.contract_activity where id=$1",
            [activity],
          );
        }),
      ).rejects.toMatchObject({ code: "42501" });
      await expect(
        tx.savepoint((savepoint) =>
          savepoint.unsafe(
            "update public.contract_activity set payload='{}' where id=$1",
            [activity],
          ),
        ),
      ).rejects.toMatchObject({ code: "42501" });
      await tx.unsafe("reset role");
      await expect(
        tx.savepoint((savepoint) =>
          savepoint.unsafe("delete from public.contract_activity where id=$1", [
            activity,
          ]),
        ),
      ).rejects.toMatchObject({ message: "APPEND_ONLY" });
      throw rollback;
    }),
  ).rejects.toBe(rollback);
});
