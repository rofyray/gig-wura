import { afterAll, afterEach, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { createDatabase, payoutMethods, kycVerifications } from "@gigwura/db";
import { DomainError } from "@gigwura/shared/errors";
import {
  paymentFixture,
  rolledBack,
  providerFixture,
} from "../securepay/fixtures";
import { addPayoutMethodInTx, previewAccountName } from "./methods";
import {
  configurePaymentDependencies,
  paymentDependencies,
} from "./dependencies";
const original = paymentDependencies();
afterEach(() => configurePaymentDependencies(original));
const url = process.env.DATABASE_URL!;
if (!["localhost", "127.0.0.1"].includes(new URL(url).hostname))
  throw new Error("Local database required");
const { db, close } = createDatabase(url);
afterAll(close);
const input = {
  type: "mobile_money" as const,
  bankCode: "MTN" as const,
  accountNumber: "+233551234987",
  confirmedName: "Adjoa Mensah",
};
const provider = () =>
  providerFixture({
    resolveAccount: () =>
      Promise.resolve({
        account_number: input.accountNumber,
        account_name: input.confirmedName,
      }),
    createRecipient: () =>
      Promise.resolve({
        recipient_code: "RCP_test_method",
        details: { account_name: input.confirmedName, bank_name: "MTN" },
      }),
  });
it("requires a fresh step-up before resolving or saving an account", async () =>
  rolledBack(db, async (tx) => {
    const f = await paymentFixture(tx),
      client = provider();
    client.resolveAccount = vi.fn(client.resolveAccount);
    configurePaymentDependencies({
      ...original,
      requireStepUp: () => Promise.reject(new DomainError("STEP_UP_REQUIRED")),
    });
    await expect(
      addPayoutMethodInTx(tx, f.freelancerId, input, client),
    ).rejects.toMatchObject({ code: "STEP_UP_REQUIRED" });
    expect(client.resolveAccount).not.toHaveBeenCalled();
  }));
it("stores only masked/hash identifiers and holds a cross-user duplicate under canonical phone hashing", async () =>
  rolledBack(db, async (tx) => {
    const f = await paymentFixture(tx);
    configurePaymentDependencies({
      ...original,
      requireStepUp: () => Promise.resolve(),
      matchesVerifiedName: () => true,
    });
    for (const userId of [f.freelancerId, f.otherId])
      await tx.insert(kycVerifications).values({
        userId,
        provider: "mock",
        status: "verified",
        verifiedName: "Adjoa Mensah",
        attempt: 1,
        consentAt: new Date(),
      });
    const first = await addPayoutMethodInTx(
      tx,
      f.freelancerId,
      input,
      provider(),
    );
    const duplicate = await addPayoutMethodInTx(
      tx,
      f.otherId,
      { ...input, accountNumber: "+233551234987" },
      provider(),
    );
    expect(first.heldForReview).toBe(false);
    expect(duplicate.heldForReview).toBe(true);
    const rows = await tx
      .select()
      .from(payoutMethods)
      .where(eq(payoutMethods.id, duplicate.id));
    expect(JSON.stringify(rows)).not.toContain("0551234987");
    expect(JSON.stringify(rows)).not.toContain("233551234987");
    expect(rows[0]?.verifiedAt).toBeNull();
  }));
it("name mismatch keeps a saved method on hold and MoMo resolve can fall back to recipient name", async () =>
  rolledBack(db, async (tx) => {
    const f = await paymentFixture(tx);
    configurePaymentDependencies({
      ...original,
      requireStepUp: () => Promise.resolve(),
      matchesVerifiedName: () => false,
    });
    const client = provider();
    client.resolveAccount = () => Promise.reject(new Error("No resolution"));
    expect(await previewAccountName(input, client)).toMatchObject({
      name: "Adjoa Mensah",
      source: "recipient",
    });
    const method = await addPayoutMethodInTx(tx, f.freelancerId, input, client);
    expect(method.heldForReview).toBe(true);
  }));
