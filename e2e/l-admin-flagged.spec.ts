import { randomUUID } from "node:crypto";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import postgres from "postgres";
import { test, expect } from "./fixtures/auth";

function localDatabase() {
  const url = process.env.DATABASE_URL!,
    parsed = new URL(url);
  if (
    !["localhost", "127.0.0.1"].includes(parsed.hostname) ||
    parsed.port !== "56322"
  )
    throw new Error(
      "Flagged-payment fixtures require local database port 56322",
    );
  return postgres(url, { prepare: false });
}
test("finance reconciles an unmatched charge only after a full provider refund, with one audit and journal", async ({
  page,
  asUser,
  db,
}) => {
  test.setTimeout(120000);
  const base = new URL(
    process.env.PAYSTACK_BASE_URL ?? "http://127.0.0.1:4010",
  );
  if (!["127.0.0.1", "localhost"].includes(base.hostname))
    throw new Error("Flagged fixtures require the local Paystack mock");
  const connection = localDatabase(),
    reference = `e2e-flagged-${randomUUID()}`;
  async function fixture(operation: "seed" | "refund" | "cleanup") {
    const response = await fetch(new URL("/_test/flagged-fixture", base), {
      method: "POST",
      redirect: "error",
      headers: {
        Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ operation, reference }),
    });
    if (!response.ok)
      throw new Error(
        `Local flagged fixture ${operation} failed (${response.status})`,
      );
    return (await response.json()) as { data: Record<string, unknown> };
  }
  const { data: charge } = await fixture("seed");
  let eventId: string | undefined;
  try {
    const admin = await asUser("ops");
    const script = `
      import {createDatabase,safetyEvents} from './packages/db/src/index.ts';
      import {sql} from 'drizzle-orm';
      import {applyVerifiedCharge} from './packages/server/src/securepay/funding.ts';
      const c=JSON.parse(process.argv[1]); c.id=String(c.id);
      const {db,close}=createDatabase(process.env.DATABASE_URL);
      try { await db.transaction(async tx=>{await applyVerifiedCharge(tx,c.reference,c);});
        const rows=await db.select().from(safetyEvents).where(sql\`refs->>'reference'=\${c.reference}\`);
        console.log(rows[0].id);
      } finally {await close();}
    `;
    const seeded = await promisify(execFile)(
      process.execPath,
      [
        "--conditions=react-server",
        "--import",
        "tsx",
        "--input-type=module",
        "-e",
        script,
        JSON.stringify(charge),
      ],
      { timeout: 30000 },
    );
    eventId = seeded.stdout.trim();
    expect(eventId).toMatch(/^[0-9a-f-]{36}$/);
    await page.goto(`/admin/payments?tab=flagged&id=${eventId}&kind=event`);
    const drawer = page.getByRole("dialog");
    await expect(
      drawer.getByRole("heading", { name: "Unmatched charge", exact: true }),
    ).toBeVisible();
    await drawer
      .getByLabel("Reason for the audit record", { exact: true })
      .fill("Checked provider refund evidence against this charge.");
    await drawer.getByRole("textbox", { name: /Type.*1500/ }).fill("1500");
    await drawer.getByRole("button", { name: "Confirm", exact: true }).click();
    await expect(drawer.getByRole("alert")).toBeVisible();
    const unresolved = await connection.unsafe<{ n: number }[]>(
      "select count(*)::int n from audit_logs where target_id=$1 and action='admin.flagged.resolve'",
      [eventId],
    );
    expect(unresolved[0]!.n).toBe(0);
    await fixture("refund");
    await drawer.getByRole("button", { name: "Confirm", exact: true }).click();
    await expect(
      drawer.getByText("Payment reconciled and flag resolved."),
    ).toBeVisible();
    await page.reload();
    await expect(
      page
        .getByRole("dialog")
        .getByText("Payment reconciled and flag resolved."),
    ).toBeVisible();
    const audits = await connection.unsafe<{ n: number }[]>(
      "select count(*)::int n from audit_logs where target_id=$1 and action='admin.flagged.resolve'",
      [eventId],
    );
    expect(audits[0]!.n).toBe(1);
    const postings = await connection.unsafe<
      { debit: string; credit: string }[]
    >(
      "select sum(p.debit_pesewas)::text debit,sum(p.credit_pesewas)::text credit from ledger_postings p join ledger_transactions t on t.id=p.transaction_id where t.idempotency_key=$1",
      [`suspense_refund:${reference}`],
    );
    expect(postings[0]).toMatchObject({ debit: "150000", credit: "150000" });
    expect(
      (
        await db.auth.admin.updateUserById(admin.id, {
          app_metadata: { role: "admin", admin_scopes: ["support"] },
        })
      ).error,
    ).toBeNull();
    await page.goto("/admin/payments?tab=flagged");
    await expect(
      page.getByRole("heading", { name: "Flagged payments", exact: true }),
    ).toHaveCount(0);
  } finally {
    await connection.begin(async (tx) => {
      await tx.unsafe("set local session_replication_role=replica");
      const entries = await tx.unsafe<{ id: string }[]>(
        "select id from ledger_transactions where refs->>'reference'=$1",
        [reference],
      );
      const ids = entries.map((r) => r.id);
      if (ids.length) {
        await tx.unsafe(
          "select id from ledger_accounts where id in(select account_id from ledger_postings where transaction_id=any($1::uuid[])) order by id for update",
          [ids],
        );
        await tx.unsafe(
          "update ledger_accounts a set balance_pesewas=a.balance_pesewas-p.delta from(select l.account_id,sum(case when k.kind in('asset','expense') then l.debit_pesewas-l.credit_pesewas else l.credit_pesewas-l.debit_pesewas end) delta from ledger_postings l join ledger_accounts k on k.id=l.account_id where l.transaction_id=any($1::uuid[]) group by l.account_id) p where a.id=p.account_id",
          [ids],
        );
        await tx.unsafe(
          "delete from ledger_postings where transaction_id=any($1::uuid[])",
          [ids],
        );
        await tx.unsafe(
          "delete from ledger_transactions where id=any($1::uuid[])",
          [ids],
        );
      }
      if (eventId)
        await tx.unsafe("delete from audit_logs where target_id=$1", [eventId]);
      await tx.unsafe("delete from safety_events where refs->>'reference'=$1", [
        reference,
      ]);
    });
    await connection.end();
    await fixture("cleanup");
  }
});
