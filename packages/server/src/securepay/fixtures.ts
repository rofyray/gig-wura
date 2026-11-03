import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import {
  contracts,
  milestones,
  payments,
  freelancerProfiles,
  payoutMethods,
  type Transaction,
  type Database,
} from "@gigwura/db";
import type { PaystackClient, Charge } from "../paystack/client";
export async function paymentFixture(tx: Transaction) {
  const clientId = randomUUID(),
    freelancerId = randomUUID(),
    otherId = randomUUID();
  for (const id of [clientId, freelancerId, otherId])
    await tx.execute(
      sql`insert into auth.users(id,email) values(${id},${id + "@example.test"})`,
    );
  await tx.insert(freelancerProfiles).values({
    userId: freelancerId,
    handle: `pay${freelancerId.replaceAll("-", "").slice(0, 20)}`,
    kycStatus: "verified",
  });
  const [contract] = await tx
    .insert(contracts)
    .values({
      clientId,
      freelancerId,
      source: "custom_offer",
      title: "Payment fixture",
      type: "milestones",
      platformFeeBps: 1000,
      processingFeeBps: 195,
      configVersion: 1,
      clientEntityType: "individual",
    })
    .returning();
  const [milestone] = await tx
    .insert(milestones)
    .values({
      contractId: contract!.id,
      seq: 1,
      kind: "milestone",
      title: "Fixture milestone",
      amountPesewas: 150000,
      state: "awaiting_funding",
    })
    .returning();
  const [method] = await tx
    .insert(payoutMethods)
    .values({
      userId: freelancerId,
      type: "mobile_money",
      bankCode: "MTN",
      accountNumberMasked: "*****4987",
      accountNumberHash: randomUUID(),
      accountName: "Adjoa Mensah",
      recipientCode: "RCP_fixture",
      isDefault: true,
      verifiedAt: new Date(),
    })
    .returning();
  return {
    clientId,
    freelancerId,
    otherId,
    contract: contract!,
    milestone: milestone!,
    method: method!,
  };
}
export async function rolledBack(
  db: Database,
  fn: (tx: Transaction) => Promise<void>,
) {
  const rollback = new Error("Fixture rollback");
  try {
    await db.transaction(async (tx) => {
      await fn(tx);
      await tx.execute(sql`set constraints all immediate`);
      throw rollback;
    });
  } catch (error) {
    if (error !== rollback) throw error;
  }
}
export function chargeFor(
  p: typeof payments.$inferSelect,
  overrides: Partial<Charge> = {},
): Charge {
  return {
    id: "123456",
    reference: p.reference,
    status: "success",
    amount: p.totalPesewas,
    currency: "GHS",
    channel: "mobile_money",
    fees: 2500,
    paid_at: new Date().toISOString(),
    ...overrides,
  };
}
export function providerFixture(
  overrides: Partial<PaystackClient> = {},
): PaystackClient {
  const unused = () => Promise.reject(new Error("Unexpected provider call"));
  return {
    initialize: (p) =>
      Promise.resolve({
        access_code: "access_mock",
        authorization_url: "https://checkout.paystack.com/mock",
        reference: p.reference,
      }),
    verify: unused,
    listTransactions: unused,
    listBanks: unused,
    resolveAccount: unused,
    createRecipient: unused,
    balance: () => Promise.resolve([{ currency: "GHS", balance: 10000000 }]),
    transfer: unused,
    verifyTransfer: unused,
    listTransfers: unused,
    refund: unused,
    retryRefundWithCustomerDetails: unused,
    listRefunds: unused,
    ...overrides,
  };
}
