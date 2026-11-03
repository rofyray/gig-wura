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
    throw new Error("Admin trust fixtures require local database port 56322");
  return postgres(url, { prepare: false });
}
// The fixture uses real funding and trust domain functions, with only the external
// payment provider replaced. All decisions below run through browser server actions.
async function fundAndOpen(
  clientId: string,
  freelancerId: string,
  contractId: string,
  milestoneId: string,
) {
  const check = localDatabase();
  await check.end(); // Validate before starting a process that can write fixture rows.
  const script = `
    import { createDatabase, contracts, milestones, payments } from './packages/db/src/index.ts';
    import { eq } from 'drizzle-orm';
    import { startFundingInTx, applyVerifiedCharge } from './packages/server/src/securepay/funding.ts';
    import { providerFixture, chargeFor } from './packages/server/src/securepay/fixtures.ts';
    import { openDispute, respondDispute } from './packages/server/src/disputes/index.ts';
    const input = JSON.parse(process.argv[1]);
    const {db,close}=createDatabase(process.env.DATABASE_URL);
    try {
      const id=await db.transaction(async tx=>{
        await tx.insert(contracts).values({id:input.contractId,clientId:input.clientId,freelancerId:input.freelancerId,source:'custom_offer',title:'Admin trust browser contract',type:'milestones',platformFeeBps:1000,processingFeeBps:195,configVersion:1,clientEntityType:'individual'});
        await tx.insert(milestones).values({id:input.milestoneId,contractId:input.contractId,seq:1,kind:'milestone',title:'Reconciliation',amountPesewas:150000,state:'awaiting_funding'});
        const init=await startFundingInTx(tx,input.clientId,input.milestoneId,providerFixture());
        const [payment]=await tx.select().from(payments).where(eq(payments.reference,init.reference));
        await applyVerifiedCharge(tx,payment.reference,chargeFor(payment));
        await tx.update(contracts).set({state:'active'}).where(eq(contracts.id,input.contractId));
        const d=await openDispute(input.clientId,{contractId:input.contractId,milestoneId:input.milestoneId,reasonCode:'not_as_agreed',statement:'The supplied records omit the reconciliation we agreed and the missing entries prevent completion.'},tx);
        await respondDispute(input.freelancerId,d.id,{statement:'The delivered records cover the supplied source documents and the remaining adjustment can return to the client.'},tx);
        return d.id;
      });
      console.log(id);
    } finally { await close(); }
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
      JSON.stringify({ clientId, freelancerId, contractId, milestoneId }),
    ],
    { timeout: 30000 },
  );
  return result.stdout.trim();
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

test("L-ADMIN-TRUST support decides 60/40 with guarded confirmation and persisted evidence", async ({
  page,
  context,
  asUser,
  db,
}) => {
  test.setTimeout(120000);
  await page.setViewportSize({ width: 1440, height: 1000 });
  const client = await asUser("adjoa"),
    clientCookies = await context.cookies();
  const freelancer = await asUser("efua"),
    admin = await asUser("ops"),
    adminCookies = await context.cookies();
  const contractId = randomUUID(),
    milestoneId = randomUUID();
  let evidencePath: string | undefined;
  try {
    expect(
      (
        await db.auth.admin.updateUserById(admin.id, {
          app_metadata: { role: "admin", admin_scopes: ["support"] },
        })
      ).error,
    ).toBeNull();
    const disputeId = await fundAndOpen(
      client.id,
      freelancer.id,
      contractId,
      milestoneId,
    );
    expect(disputeId).toMatch(/^[0-9a-f-]{36}$/);
    evidencePath = `${disputeId}/${client.id}/${randomUUID()}`;
    const bytes = Buffer.from("entry,status\nreconciliation,missing\n");
    expect(
      (
        await db.storage
          .from("dispute-evidence")
          .upload(evidencePath, bytes, { contentType: "text/csv" })
      ).error,
    ).toBeNull();
    expect(
      (
        await db
          .from("disputes")
          .update({
            evidence: [
              {
                kind: "opening",
                userId: client.id,
                statement:
                  "The missing entries are listed in the attached file.",
                files: [
                  {
                    path: evidencePath,
                    name: "opening-evidence.csv",
                    mime: "text/csv",
                    size: bytes.length,
                  },
                ],
                at: new Date().toISOString(),
              },
            ],
          })
          .eq("id", disputeId)
      ).error,
    ).toBeNull();
    await page.goto(`/admin/disputes?id=${disputeId}`);
    const drawer = page.getByRole("dialog");
    await expect(
      drawer.getByRole("heading", {
        name: "Admin trust browser contract",
        exact: true,
      }),
    ).toBeVisible();
    const evidence = drawer.getByRole("link", { name: "opening-evidence.csv" });
    const href = await evidence.getAttribute("href");
    expect(href).toBeTruthy();
    const downloaded = await page.request.get(href!);
    expect(downloaded.ok()).toBe(true);
    expect(await downloaded.body()).toEqual(bytes);
    await context.clearCookies();
    await context.addCookies(clientCookies);
    const denied = await page.request.get(href!, { maxRedirects: 0 });
    expect(denied.status()).toBe(307);
    expect(new URL(denied.headers().location!, page.url()).pathname).toBe("/");
    await context.clearCookies();
    await context.addCookies(adminCookies);
    const freelancerInput = drawer.getByRole("textbox", {
      name: "Freelancer allocation",
      exact: true,
    });
    const clientInput = drawer.getByRole("textbox", {
      name: "Client refund",
      exact: true,
    });
    const confirm = drawer.getByRole("button", {
      name: "Confirm",
      exact: true,
    });
    await expect(confirm).toBeDisabled();
    await drawer
      .getByRole("textbox", { name: "Type 1500.00 to confirm" })
      .fill("1499.99");
    await expect(confirm).toBeDisabled();
    await drawer
      .getByRole("textbox", { name: "Type 1500.00 to confirm" })
      .fill("1500.00");
    await clientInput.fill("9.99");
    await confirm.click();
    await expect(
      drawer
        .getByText("A partial client refund must be at least GH₵ 10.00.")
        .first(),
    ).toBeVisible();
    await freelancerInput.fill("900.00");
    await expect(clientInput).toHaveValue("600.00");
    await confirm.click();
    await expect(
      drawer.getByText("Explain the decision in at least 50 characters."),
    ).toBeVisible();
    const preview = drawer.locator("section.admin-review-form");
    await expect(
      preview.getByText("GH₵ 810.00", { exact: true }),
    ).toBeVisible();
    await expect(preview.getByText("GH₵ 90.00", { exact: true })).toBeVisible();
    await drawer
      .getByRole("textbox", { name: "Decision rationale", exact: true })
      .fill(
        "The evidence supports payment for the completed reconciliation and a refund for the missing agreed records.",
      );
    await drawer
      .getByRole("textbox", {
        name: "Reason for the audit record",
        exact: true,
      })
      .fill(
        "Both statements and the attached reconciliation evidence were reviewed.",
      );
    await confirm.click();
    await expect
      .poll(
        async () =>
          (
            await db
              .from("disputes")
              .select("state")
              .eq("id", disputeId)
              .single()
          ).data?.state,
      )
      .toBe("closed");
    const saved = await db
      .from("disputes")
      .select("decision")
      .eq("id", disputeId)
      .single();
    expect(saved.data?.decision).toMatchObject({
      to_freelancer_pesewas: 90000,
      to_client_pesewas: 60000,
      decided_by: admin.id,
    });
    const refund = await db
      .from("refunds")
      .select("amount_pesewas,status")
      .eq("milestone_id", milestoneId)
      .single();
    expect(refund.data).toMatchObject({
      amount_pesewas: 60000,
      status: "queued",
    });
    const sql = localDatabase();
    try {
      const [hold] =
        await sql`select balance_pesewas from ledger_accounts where id=${`hold:${milestoneId}`}`;
      const [clearing] =
        await sql`select balance_pesewas from ledger_accounts where id=${`wallet:${freelancer.id}:clearing`}`;
      expect(Number(hold!.balance_pesewas)).toBe(0);
      expect(Number(clearing!.balance_pesewas)).toBe(81000);
      expect(
        await sql`select id from audit_logs where target_id=${disputeId} and action='admin.dispute.decide'`,
      ).toHaveLength(1);
    } finally {
      await sql.end();
    }
    await page.reload();
    await expect(
      drawer.getByText("This dispute is closed.", { exact: true }),
    ).toBeVisible();
    await expect(
      drawer.getByRole("button", { name: "Confirm", exact: true }),
    ).toHaveCount(0);
  } finally {
    if (evidencePath)
      expect(
        (await db.storage.from("dispute-evidence").remove([evidencePath]))
          .error,
      ).toBeNull();
    await cleanup([client.id, freelancer.id, admin.id], contractId);
  }
});

test("L-ADMIN-TRUST report dismissal persists and suspension is super-only", async ({
  page,
  asUser,
  db,
}) => {
  test.setTimeout(90000);
  await page.setViewportSize({ width: 1440, height: 1000 });
  const reporter = await asUser("adjoa"),
    target = await asUser("efua"),
    support = await asUser("ops");
  const reportId = randomUUID(),
    suspensionReportId = randomUUID();
  let superId: string | undefined;
  try {
    expect(
      (
        await db.auth.admin.updateUserById(support.id, {
          app_metadata: { role: "admin", admin_scopes: ["support"] },
        })
      ).error,
    ).toBeNull();
    expect(
      (
        await db.from("reports").insert(
          [reportId, suspensionReportId].map((id) => ({
            id,
            reporter_id: reporter.id,
            target_type: "user" as const,
            target_id: target.id,
            reason_code: "scam",
            details: "The account sent suspicious payment requests.",
          })),
        )
      ).error,
    ).toBeNull();
    await page.goto(`/admin/reports?id=${reportId}`);
    let drawer = page.getByRole("dialog");
    const decision = drawer.getByRole("combobox", {
      name: "Decision",
      exact: true,
    });
    await expect(decision.locator('option[value="suspend_user"]')).toHaveCount(
      0,
    );
    // Simulate a forged client selection; the domain must still reject this scope.
    await decision.evaluate((select) => {
      const option = document.createElement("option");
      option.value = "suspend_user";
      option.textContent = "Suspend user";
      select.append(option);
    });
    await decision.selectOption("suspend_user");
    await drawer
      .getByRole("textbox", {
        name: "Reason for the audit record",
        exact: true,
      })
      .fill(
        "The reported payment requests require an account suspension review.",
      );
    await drawer
      .getByRole("button", { name: "Save decision", exact: true })
      .click();
    await expect(drawer.getByRole("alert")).toBeVisible();
    expect(
      (await db.from("users").select("status").eq("id", target.id).single())
        .data?.status,
    ).toBe("active");
    expect(
      (await db.from("reports").select("status").eq("id", reportId).single())
        .data?.status,
    ).toBe("open");
    await decision.selectOption("dismiss");
    await drawer
      .getByRole("button", { name: "Save decision", exact: true })
      .click();
    await expect
      .poll(
        async () =>
          (
            await db
              .from("reports")
              .select("status")
              .eq("id", reportId)
              .single()
          ).data?.status,
      )
      .toBe("dismissed");
    const handled = await db
      .from("reports")
      .select("action,handled_by")
      .eq("id", reportId)
      .single();
    expect(handled.data).toEqual({ action: "dismiss", handled_by: support.id });
    superId = (await asUser("super")).id;
    await page.goto(`/admin/reports?id=${suspensionReportId}`);
    drawer = page.getByRole("dialog");
    await drawer
      .getByRole("combobox", { name: "Decision", exact: true })
      .selectOption("suspend_user");
    await drawer
      .getByRole("textbox", {
        name: "Reason for the audit record",
        exact: true,
      })
      .fill(
        "The reported payment requests require an account suspension review.",
      );
    await drawer
      .getByRole("button", { name: "Save decision", exact: true })
      .click();
    await expect
      .poll(
        async () =>
          (await db.from("users").select("status").eq("id", target.id).single())
            .data?.status,
      )
      .toBe("suspended");
    expect(
      (
        await db
          .from("reports")
          .select("status,action,handled_by")
          .eq("id", suspensionReportId)
          .single()
      ).data,
    ).toEqual({
      status: "actioned",
      action: "suspend_user",
      handled_by: superId,
    });
    // The refreshed detail writes an access audit. Wait for that render before cleanup.
    await expect(
      drawer.getByText("This report has already been handled.", {
        exact: true,
      }),
    ).toBeVisible();
  } finally {
    await page.goto("about:blank");
    await cleanup([
      reporter.id,
      target.id,
      support.id,
      ...(superId ? [superId] : []),
    ]);
  }
});
