import { randomUUID } from "node:crypto";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import postgres from "postgres";
import { test, expect } from "./fixtures/auth";

function localDatabase() {
  const url = process.env.DATABASE_URL!;
  const parsed = new URL(url);
  if (
    !["localhost", "127.0.0.1"].includes(parsed.hostname) ||
    parsed.port !== "56322"
  )
    throw new Error("Admin refund fixtures require local database port 56322");
  return postgres(url, { prepare: false });
}
// Seed money through the real funding/refund domains against the app's local Paystack mock.
async function refundFixture(
  clientId: string,
  freelancerId: string,
  contractId: string,
  milestoneId: string,
  status: "failed" | "needs_attention",
) {
  const check = localDatabase();
  await check.end();
  const base = new URL(process.env.PAYSTACK_BASE_URL!);
  if (!["127.0.0.1", "localhost"].includes(base.hostname))
    throw new Error("Refund E2E requires the local Paystack mock");
  const script = `
    import {createDatabase,contracts,milestones,payments} from './packages/db/src/index.ts';
    import {eq} from 'drizzle-orm';
    import {startFundingInTx,applyVerifiedCharge} from './packages/server/src/securepay/funding.ts';
    import {refundMilestone,applyRefundResultInTx} from './packages/server/src/securepay/refunds.ts';
    import {createPaystackClient} from './packages/server/src/paystack/client.ts';
    const input=JSON.parse(process.argv[1]);
    const provider=createPaystackClient({secret:process.env.PAYSTACK_SECRET_KEY,baseUrl:process.env.PAYSTACK_BASE_URL,fetch:(url,options)=>fetch(url,{...options,headers:{...options.headers,'x-mock-scenario':input.status==='failed'?'refund_failed':'refund_needs_attention'}})});
    const {db,close}=createDatabase(process.env.DATABASE_URL);
    try {
      const result=await db.transaction(async tx=>{
        await tx.insert(contracts).values({id:input.contractId,clientId:input.clientId,freelancerId:input.freelancerId,source:'custom_offer',title:'Admin refund browser contract',type:'milestones',platformFeeBps:1000,processingFeeBps:195,configVersion:1,clientEntityType:'individual'});
        await tx.insert(milestones).values({id:input.milestoneId,contractId:input.contractId,seq:1,kind:'milestone',title:'Reconciliation',amountPesewas:150000,state:'awaiting_funding'});
        const init=await startFundingInTx(tx,input.clientId,input.milestoneId,provider);
        await applyVerifiedCharge(tx,init.reference,await provider.verify(init.reference));
        await tx.update(contracts).set({state:'active'}).where(eq(contracts.id,input.contractId));
        const r=await refundMilestone(tx,input.milestoneId,'remaining',{code:'browser_fixture',requestedBy:input.clientId,requestId:input.contractId});
        const result=await provider.refund({transaction:init.reference,amountPesewas:r.amountPesewas,merchantNote:'gw-refund:'+r.refundId});
        await applyRefundResultInTx(tx,r.refundId,result.status,result.id);
        return {id:r.refundId,providerId:result.id};
      }); console.log(JSON.stringify(result));
    } finally {await close();}
  `;
  const result = await promisify(execFile)(
    process.execPath,
    [
      "--conditions=react-server",
      "--import",
      "tsx",
      "--input-type=module",
      "-e",
      script,
      JSON.stringify({
        clientId,
        freelancerId,
        contractId,
        milestoneId,
        status,
      }),
    ],
    { timeout: 30000 },
  );
  return JSON.parse(result.stdout.trim()) as { id: string; providerId: string };
}
async function cleanup(ids: string[], contractId?: string) {
  const db = localDatabase();
  try {
    await db.begin(async (tx) => {
      // Only disposable fixture identities and their rows are eligible for cleanup.
      const actors = await tx.unsafe<{ id: string }[]>(
        "select id from users where id=any($1::uuid[]) and email like 'e2e-%@example.test'",
        [ids],
      );
      if (actors.length !== ids.length)
        throw new Error("Refusing cleanup outside disposable E2E identities");
      await tx.unsafe("set local session_replication_role=replica");
      // Lifecycle hooks can create pair + contract conversations, including system messages.
      // Both participants must belong to this fixture before any conversation is eligible.
      const conversations = await tx.unsafe<{ id: string }[]>(
        "select id from conversations where user_a=any($1::uuid[]) and user_b=any($2::uuid[])",
        [ids, ids],
      );
      const conversationIds = conversations.map((row) => row.id);
      if (conversationIds.length) {
        await tx.unsafe(
          "delete from message_reads where conversation_id=any($1::uuid[])",
          [conversationIds],
        );
        await tx.unsafe(
          "delete from messages where conversation_id=any($1::uuid[])",
          [conversationIds],
        );
        await tx.unsafe("delete from conversations where id=any($1::uuid[])", [
          conversationIds,
        ]);
      }
      if (contractId) {
        const entries = await tx.unsafe<{ id: string }[]>(
          "select id from ledger_transactions where refs->>'paymentId' in(select id::text from payments where contract_id=$1) or refs->>'milestoneId' in(select id::text from milestones where contract_id=$2) or refs->>'refundId' in(select r.id::text from refunds r join milestones m on m.id=r.milestone_id where m.contract_id=$3)",
          [contractId, contractId, contractId],
        );
        const journals = entries.map((entry) => entry.id);
        if (journals.length) {
          // Undo this fixture's contribution, never restore a stale global snapshot.
          await tx.unsafe(
            "select id from ledger_accounts where id in(select account_id from ledger_postings where transaction_id=any($1::uuid[])) order by id for update",
            [journals],
          );
          await tx.unsafe(
            "update ledger_accounts a set balance_pesewas=a.balance_pesewas-p.delta from(select l.account_id,sum(case when k.kind in('asset','expense') then l.debit_pesewas-l.credit_pesewas else l.credit_pesewas-l.debit_pesewas end) delta from ledger_postings l join ledger_accounts k on k.id=l.account_id where l.transaction_id=any($1::uuid[]) group by l.account_id) p where a.id=p.account_id",
            [journals],
          );
          await tx.unsafe(
            "delete from ledger_postings where transaction_id=any($1::uuid[])",
            [journals],
          );
          await tx.unsafe(
            "delete from ledger_transactions where id=any($1::uuid[])",
            [journals],
          );
        }
        await tx.unsafe(
          "delete from scheduled_tasks where ref_id=$1 or ref_id in(select id from milestones where contract_id=$2 union select id from payments where contract_id=$3 union select id from disputes where contract_id=$4 union select id from refunds where milestone_id in(select id from milestones where contract_id=$5) union select id from clearing_items where contract_id=$6)",
          [
            contractId,
            contractId,
            contractId,
            contractId,
            contractId,
            contractId,
          ],
        );
        await tx.unsafe("delete from receipts where contract_id=$1", [
          contractId,
        ]);
        await tx.unsafe("delete from clearing_items where contract_id=$1", [
          contractId,
        ]);
        await tx.unsafe(
          "delete from refunds where milestone_id in(select id from milestones where contract_id=$1)",
          [contractId],
        );
        await tx.unsafe("delete from payments where contract_id=$1", [
          contractId,
        ]);
        await tx.unsafe("delete from disputes where contract_id=$1", [
          contractId,
        ]);
        await tx.unsafe("delete from contract_requests where contract_id=$1", [
          contractId,
        ]);
        await tx.unsafe("delete from deliveries where contract_id=$1", [
          contractId,
        ]);
        await tx.unsafe("delete from contract_activity where contract_id=$1", [
          contractId,
        ]);
        await tx.unsafe(
          "delete from ledger_accounts where id in(select 'hold:'||id::text from milestones where contract_id=$1) and balance_pesewas=0",
          [contractId],
        );
        await tx.unsafe("delete from milestones where contract_id=$1", [
          contractId,
        ]);
        await tx.unsafe("delete from contracts where id=$1", [contractId]);
      }
      await tx.unsafe(
        "delete from ledger_accounts where id in(select 'wallet:'||u::text||':'||s from unnest($1::uuid[]) u cross join unnest(array['clearing','available','in_transit']) s) and balance_pesewas=0",
        [ids],
      );
      await tx.unsafe("delete from reports where reporter_id=any($1::uuid[])", [
        ids,
      ]);
      await tx.unsafe("delete from audit_logs where actor_id=any($1::uuid[])", [
        ids,
      ]);
      await tx.unsafe(
        "delete from safety_events where user_id=any($1::uuid[])",
        [ids],
      );
      await tx.unsafe(
        "delete from notification_outbox where user_id=any($1::uuid[])",
        [ids],
      );
      await tx.unsafe(
        "delete from notifications where user_id=any($1::uuid[])",
        [ids],
      );
    });
  } finally {
    await db.end();
  }
}

for (const status of ["needs_attention", "failed"] as const) {
  test(`L-ADMIN-REFUNDS finance retries ${status} through the real action and ledger`, async ({
    page,
    asUser,
    db,
  }) => {
    test.setTimeout(120000);
    await page.setViewportSize({ width: 1440, height: 1000 });
    const client = await asUser("adjoa"),
      freelancer = await asUser("efua"),
      admin = await asUser("ops");
    const contractId = randomUUID(),
      milestoneId = randomUUID();
    const sql = localDatabase();
    try {
      const refund = await refundFixture(
        client.id,
        freelancer.id,
        contractId,
        milestoneId,
        status,
      );
      expect(
        (await db.from("refunds").select("status").eq("id", refund.id).single())
          .data?.status,
      ).toBe(status);
      await page.goto(`/admin/payments?tab=refunds&id=${refund.id}`);
      const drawer = page.getByRole("dialog");
      await expect(
        drawer.getByRole("heading", {
          name:
            status === "failed"
              ? "Create a replacement refund"
              : "Retry refund with bank details",
          exact: true,
        }),
      ).toBeVisible();
      const confirm = drawer.getByRole("button", {
        name: "Confirm",
        exact: true,
      });
      await expect(confirm).toBeDisabled();
      await drawer
        .getByRole("textbox", { name: "Type 1500.00 to confirm", exact: true })
        .fill("1499.99");
      await expect(confirm).toBeDisabled();
      await drawer
        .getByRole("textbox", { name: "Type 1500.00 to confirm", exact: true })
        .fill("1500.00");
      await drawer
        .getByRole("textbox", {
          name: "Reason for the audit record",
          exact: true,
        })
        .fill(
          "Customer details and the original refund outcome have been reviewed.",
        );
      if (status === "needs_attention") {
        await confirm.click();
        await expect(drawer.getByRole("alert")).toHaveText(
          "Choose a bank and enter a valid account number.",
        );
        await drawer
          .getByRole("combobox", { name: "Customer bank", exact: true })
          .selectOption("9");
        await drawer
          .getByRole("textbox", {
            name: "Customer account number",
            exact: true,
          })
          .fill("0123456789");
      } else
        await expect(
          drawer.getByRole("textbox", {
            name: "Customer account number",
            exact: true,
          }),
        ).toHaveCount(0);
      await confirm.click();
      if (status === "needs_attention") {
        await expect
          .poll(
            async () =>
              (
                await db
                  .from("refunds")
                  .select("status")
                  .eq("id", refund.id)
                  .single()
              ).data?.status,
          )
          .toBe("processed");
        await expect(
          drawer.getByText("Refunded", { exact: true }),
        ).toBeVisible();
        const rows = await db
          .from("refunds")
          .select("id,paystack_refund_id")
          .eq("milestone_id", milestoneId);
        expect(rows.data).toEqual([
          { id: refund.id, paystack_refund_id: refund.providerId },
        ]);
      } else {
        await expect
          .poll(
            async () =>
              (
                await db
                  .from("refunds")
                  .select("id")
                  .eq("reason", `admin_retry:${refund.id}`)
              ).data?.length,
          )
          .toBe(1);
        const replacement = (
          await db
            .from("refunds")
            .select("id,status,amount_pesewas")
            .eq("reason", `admin_retry:${refund.id}`)
            .single()
        ).data!;
        expect(replacement.id).not.toBe(refund.id);
        expect(replacement.amount_pesewas).toBe(150000);
        expect(replacement.status).toBe("queued");
        await page.reload();
        await expect(
          page.getByRole("link", {
            name: "Open replacement refund",
            exact: true,
          }),
        ).toBeVisible();
        await expect(
          page.getByRole("heading", {
            name: "Create a replacement refund",
            exact: true,
          }),
        ).toHaveCount(0);
      }
      const [hold] = await sql<
        { balance_pesewas: string }[]
      >`select balance_pesewas from ledger_accounts where id=${`hold:${milestoneId}`}`;
      expect(Number(hold!.balance_pesewas)).toBe(0);
      const audit = await db
        .from("audit_logs")
        .select("action,reason,before,after")
        .eq("target_id", refund.id)
        .eq("action", "admin.refund.retry");
      expect(audit.data).toHaveLength(1);
      expect(JSON.stringify(audit.data)).not.toContain("0123456789");
    } finally {
      await page.goto("about:blank");
      await sql.end();
      await cleanup([client.id, freelancer.id, admin.id], contractId);
    }
  });
}
