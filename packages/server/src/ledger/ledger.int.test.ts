import { randomUUID } from "node:crypto";
import { afterAll, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import {
  createDatabase,
  ledgerTransactions,
  ledgerPostings,
  ledgerAccounts,
} from "@gigwura/db";
import { postLedger, fundPostings, refundInitPostings } from "./index";
import { rolledBack } from "../securepay/fixtures";
const url = process.env.DATABASE_URL!;
if (!["localhost", "127.0.0.1"].includes(new URL(url).hostname))
  throw new Error("Local database required");
const { db, close } = createDatabase(url);
afterAll(close);
it("idempotency never appends postings to an existing transaction", async () =>
  rolledBack(db, async (tx) => {
    const id = randomUUID(),
      key = `test:${id}`,
      rows = fundPostings(
        {
          milestoneId: id,
          amountPesewas: 1000,
          processingFeePesewas: 0,
          totalPesewas: 1000,
        },
        0,
      );
    expect(await postLedger(tx, "fund", key, rows)).toEqual({ applied: true });
    expect(await postLedger(tx, "fund", key, rows)).toEqual({ applied: false });
    const [journal] = await tx
      .select()
      .from(ledgerTransactions)
      .where(eq(ledgerTransactions.idempotencyKey, key));
    expect(
      await tx
        .select()
        .from(ledgerPostings)
        .where(eq(ledgerPostings.transactionId, journal!.id)),
    ).toHaveLength(2);
    await expect(
      tx.transaction((inner) =>
        postLedger(
          inner,
          "refund_init",
          `bad:${id}`,
          refundInitPostings(id, 1001),
        ),
      ),
    ).rejects.toThrow();
    expect(
      (
        await tx
          .select()
          .from(ledgerAccounts)
          .where(eq(ledgerAccounts.id, `hold:${id}`))
      )[0]?.balancePesewas,
    ).toBe(1000);
  }));
it("two concurrent transaction services apply the same money intent once", async () => {
  const id = randomUUID(),
    key = `test:concurrent:${id}`,
    rows = fundPostings(
      {
        milestoneId: id,
        amountPesewas: 1000,
        processingFeePesewas: 0,
        totalPesewas: 1000,
      },
      0,
    );
  const outcomes = await Promise.all([
    db.transaction((tx) =>
      postLedger(tx, "fund", key, rows, { test: "concurrency" }),
    ),
    db.transaction((tx) =>
      postLedger(tx, "fund", key, rows, { test: "concurrency" }),
    ),
  ]);
  expect(outcomes.filter((r) => r.applied)).toHaveLength(1);
  const [journal] = await db
    .select()
    .from(ledgerTransactions)
    .where(eq(ledgerTransactions.idempotencyKey, key));
  expect(
    await db
      .select()
      .from(ledgerPostings)
      .where(eq(ledgerPostings.transactionId, journal!.id)),
  ).toHaveLength(2);
});
