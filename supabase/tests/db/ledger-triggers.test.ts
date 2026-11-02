import { it, expect, afterAll } from "vitest";
import { randomUUID } from "node:crypto";
import { testDatabase } from "./client";
const sql = testDatabase();
afterAll(() => sql.end());
it("commits balanced postings and updates balances exactly once", async () => {
  const transaction = randomUUID(),
    asset = `cash:${transaction}`,
    hold = `hold:${transaction}`;
  await sql.begin(async (tx) => {
    await tx.unsafe(
      "insert into ledger_accounts(id,kind) values($1,'asset'),($2,'liability')",
      [asset, hold],
    );
    await tx.unsafe(
      "insert into ledger_transactions(id,idempotency_key,type) values($1,$2,'fund')",
      [transaction, transaction],
    );
    await tx.unsafe(
      "insert into ledger_postings(transaction_id,account_id,debit_pesewas,credit_pesewas) values($1,$2,100,0),($3,$4,0,100)",
      [transaction, asset, transaction, hold],
    );
  });
  const balances =
    await sql`select balance_pesewas from ledger_accounts where id in(${asset},${hold})`;
  expect(balances.map((r) => Number(r.balance_pesewas))).toEqual([100, 100]);
  await expect(
    sql`insert into ledger_transactions(idempotency_key,type) values(${transaction},'fund')`,
  ).rejects.toThrow();
  await expect(
    sql`update ledger_postings set debit_pesewas=999 where transaction_id=${transaction}`,
  ).rejects.toThrow("APPEND_ONLY");
});
it("rejects unbalanced transactions at commit and rolls back accounts", async () => {
  const id = randomUUID(),
    account = `cash:${id}`;
  await expect(
    sql.begin(async (tx) => {
      await tx.unsafe(
        "insert into ledger_accounts(id,kind) values($1,'asset')",
        [account],
      );
      await tx.unsafe(
        "insert into ledger_transactions(id,idempotency_key,type) values($1,$2,'fund')",
        [id, id],
      );
      await tx.unsafe(
        "insert into ledger_postings(transaction_id,account_id,debit_pesewas) values($1,$2,100)",
        [id, account],
      );
    }),
  ).rejects.toThrow("UNBALANCED");
  expect(
    await sql`select id from ledger_accounts where id=${account}`,
  ).toHaveLength(0);
});
it("rejects empty transactions and negative wallet liabilities", async () => {
  const id = randomUUID();
  await expect(
    sql`insert into ledger_transactions(idempotency_key,type) values(${id},'fund')`,
  ).rejects.toThrow("UNBALANCED");
  await expect(
    sql`insert into ledger_accounts(id,kind,balance_pesewas) values(${"wallet:" + id + ":available"},'liability',-1)`,
  ).rejects.toThrow();
});
it("serializes concurrent rate-limit consumers", async () => {
  const key = randomUUID();
  const responses = await Promise.all(
    Array.from(
      { length: 20 },
      () => sql`select consume_rate_limit(${key},5,0.000001) as allowed`,
    ),
  );
  expect(responses.filter((r) => r[0]?.allowed === true)).toHaveLength(5);
});
