import { randomUUID } from "node:crypto";
import { afterAll, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import {
  createDatabase,
  payments,
  disputes,
  ledgerAccounts,
  auditLogs,
} from "@gigwura/db";
import {
  paymentFixture,
  providerFixture,
  chargeFor,
  rolledBack,
} from "../securepay/fixtures";
import { startFundingInTx, applyVerifiedCharge } from "../securepay/funding";
import { openDispute, respondDispute } from "../disputes";
import { withAuthContext } from "../auth/context";
import { createAdminTrust } from "./trust";

const url = process.env.DATABASE_URL!;
if (
  !["localhost", "127.0.0.1"].includes(new URL(url).hostname) ||
  new URL(url).port !== "56322"
)
  throw new Error("Local database required");
const { db, close } = createDatabase(url);
afterAll(close);

it("decides through the real admin adapter with typed money confirmation and atomic domain/audit effects", () =>
  rolledBack(db, async (tx) => {
    const f = await paymentFixture(tx);
    const initialized = await startFundingInTx(
      tx,
      f.clientId,
      f.milestone.id,
      providerFixture(),
    );
    const [payment] = await tx
      .select()
      .from(payments)
      .where(eq(payments.reference, initialized.reference));
    await applyVerifiedCharge(tx, payment!.reference, chargeFor(payment!));
    const dispute = await openDispute(
      f.clientId,
      {
        contractId: f.contract.id,
        milestoneId: f.milestone.id,
        reasonCode: "not_as_agreed",
        statement:
          "The delivered reconciliation does not match the agreed scope of work.",
      },
      tx,
    );
    await respondDispute(
      f.freelancerId,
      dispute.id,
      {
        statement:
          "All requested accounts have been reconciled and the evidence supports completion.",
      },
      tx,
    );
    const input = {
      id: dispute.id,
      freelancerAmountPesewas: 150000,
      clientAmountPesewas: 0,
      refundProcessingFee: false,
      rationale:
        "The submitted files and conversation demonstrate completion of all agreed deliverables.",
      reason: "Reviewed the submitted files and participant statements.",
      confirmation: "1500.00",
    };
    const act = (scopes: string[], body: typeof input) =>
      withAuthContext(
        {
          userId: f.otherId,
          sessionId: randomUUID(),
          amr: [],
          emailVerified: true,
          phoneVerified: false,
          appMetadata: { role: "admin", admin_scopes: scopes },
        },
        () => createAdminTrust(undefined, tx).decideDispute(f.otherId, body),
      );
    await expect(act(["moderation"], input)).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    await expect(
      act(["support"], { ...input, confirmation: "1.00" }),
    ).rejects.toMatchObject({ code: "VALIDATION" });
    await act(["support"], input);
    expect(
      (await tx.select().from(disputes).where(eq(disputes.id, dispute.id)))[0]
        ?.state,
    ).toBe("closed");
    expect(
      (
        await tx
          .select()
          .from(ledgerAccounts)
          .where(eq(ledgerAccounts.id, `hold:${f.milestone.id}`))
      )[0]?.balancePesewas,
    ).toBe(0);
    const audits = await tx
      .select()
      .from(auditLogs)
      .where(eq(auditLogs.targetId, dispute.id));
    expect(
      audits.filter((row) => row.action === "admin.dispute.decide"),
    ).toHaveLength(1);
    await expect(act(["support"], input)).rejects.toMatchObject({
      code: "ILLEGAL_TRANSITION",
    });
  }));
