import { randomUUID } from "node:crypto";
import { afterAll, expect, it } from "vitest";
import { eq, sql } from "drizzle-orm";
import {
  createDatabase,
  users,
  contracts,
  milestones,
  type Transaction,
} from "@gigwura/db";
import { submitRequirements } from "../services/requirements";
const url = process.env.DATABASE_URL!;
if (
  !url ||
  new URL(url).port !== "56322" ||
  !["localhost", "127.0.0.1"].includes(new URL(url).hostname)
)
  throw new Error("Local DB only");
const { db, close } = createDatabase(url);
afterAll(close);
async function cleanup(
  tx: Transaction,
  clientId: string,
  freelancerId: string,
  contractId: string,
) {
  await tx.execute(sql`set local session_replication_role=replica`);
  await tx.execute(
    sql`delete from notification_outbox where user_id in (${clientId},${freelancerId})`,
  );
  await tx.execute(
    sql`delete from notifications where user_id in (${clientId},${freelancerId})`,
  );
  await tx.execute(
    sql`delete from message_reads where conversation_id in (select id from conversations where user_a in (${clientId},${freelancerId}) or user_b in (${clientId},${freelancerId}))`,
  );
  await tx.execute(
    sql`delete from messages where conversation_id in (select id from conversations where user_a in (${clientId},${freelancerId}) or user_b in (${clientId},${freelancerId}))`,
  );
  await tx.execute(
    sql`delete from conversations where user_a in (${clientId},${freelancerId}) or user_b in (${clientId},${freelancerId})`,
  );
  await tx.execute(
    sql`delete from contract_activity where contract_id=${contractId}`,
  );
  await tx.execute(sql`delete from milestones where contract_id=${contractId}`);
  await tx.execute(sql`delete from contracts where id=${contractId}`);
  await tx.execute(
    sql`delete from users where id in (${clientId},${freelancerId})`,
  );
  await tx.execute(
    sql`delete from auth.users where id in (${clientId},${freelancerId})`,
  );
}
it("requirements waits for the milestone before locking contract, allowing a concurrent funding transaction to finish", async () => {
  const clientId = randomUUID(),
    freelancerId = randomUUID(),
    contractId = randomUUID(),
    milestoneId = randomUUID(),
    application = `requirements-${randomUUID()}`;
  await db.transaction(async (tx) => {
    for (const id of [clientId, freelancerId])
      await tx.execute(
        sql`insert into auth.users(id,email) values(${id},${`${id}@example.test`})`,
      );
    await tx
      .update(users)
      .set({ isClient: true })
      .where(eq(users.id, clientId));
    await tx.insert(contracts).values({
      id: contractId,
      clientId,
      freelancerId,
      source: "service",
      title: "Requirements lock test",
      type: "milestones",
      state: "awaiting_requirements",
      platformFeeBps: 1000,
      processingFeeBps: 195,
      configVersion: 1,
      clientEntityType: "individual",
      requirements: {
        questions: [
          {
            id: "details",
            type: "text",
            prompt: "Project details",
            required: true,
          },
        ],
        answers: [],
        delivery_days: 5,
        due_at: new Date(Date.now() + 86400000).toISOString(),
      },
    });
    await tx.insert(milestones).values({
      id: milestoneId,
      contractId,
      seq: 1,
      kind: "milestone",
      title: "First delivery",
      amountPesewas: 100000,
      state: "funded",
    });
    await tx
      .update(contracts)
      .set({ currentMilestoneId: milestoneId })
      .where(eq(contracts.id, contractId));
  });
  let submission: Promise<unknown> | undefined;
  try {
    await db.transaction(async (tx) => {
      await tx
        .select()
        .from(milestones)
        .where(eq(milestones.id, milestoneId))
        .for("update");
      submission = db.transaction(async (other) => {
        await other.execute(
          sql`select set_config('application_name',${application},true)`,
        );
        return submitRequirements(
          clientId,
          contractId,
          [{ id: "details", value: "The project details are ready" }],
          other,
        );
      });
      const deadline = Date.now() + 5000;
      let blocked = false;
      while (Date.now() < deadline) {
        const rows = await db.execute<{ waiting: boolean }>(
          sql`select wait_event_type='Lock' waiting from pg_stat_activity where application_name=${application}`,
        );
        if (rows[0]?.waiting) {
          blocked = true;
          break;
        }
        await new Promise((resolve) => setTimeout(resolve, 20));
      }
      expect(blocked).toBe(true);
      await tx.execute(sql`set local lock_timeout='2s'`);
      await tx
        .select()
        .from(contracts)
        .where(eq(contracts.id, contractId))
        .for("update");
    });
    await submission;
    expect(
      (
        await db.select().from(contracts).where(eq(contracts.id, contractId))
      )[0]!.state,
    ).toBe("active");
  } finally {
    await submission?.catch(() => {});
    await db.transaction((tx) =>
      cleanup(tx, clientId, freelancerId, contractId),
    );
  }
});
