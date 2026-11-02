import "server-only";
import { and, desc, eq, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import {
  getDatabase,
  payoutMethods,
  payouts,
  users,
  kycVerifications,
  safetyEvents,
  type Transaction,
} from "@gigwura/db";
import { DomainError } from "@gigwura/shared/errors";
import { payoutMethodInputSchema } from "@gigwura/shared/schemas";
import { configuredPaystack, type PaystackClient } from "../paystack/client";
import { hashIdentifier } from "../crypto";
import { paymentDependencies } from "./dependencies";
import { notify } from "../notify";
const confirmation = { confirmedName: z.string().trim().min(1).max(160) };
export const confirmedPayoutMethodSchema = z.discriminatedUnion("type", [
  payoutMethodInputSchema.options[0].extend(confirmation),
  payoutMethodInputSchema.options[1].extend(confirmation),
]);
export type PayoutMethodInput = z.infer<typeof confirmedPayoutMethodSchema>;
let bankCache:
  | { at: number; value: Awaited<ReturnType<PaystackClient["listBanks"]>> }
  | undefined;
export async function listProviders(
  provider: PaystackClient = configuredPaystack(),
) {
  if (bankCache && Date.now() - bankCache.at < 86400000) return bankCache.value;
  const [momo, banks] = await Promise.all([
    provider.listBanks("mobile_money"),
    provider.listBanks(),
  ]);
  const value = [
    ...new Map(
      [...momo, ...banks]
        .filter((b) => b.active && b.name.toLowerCase() !== "bank of ghana")
        .map((b) => [`${b.type}:${b.code}`, b]),
    ).values(),
  ];
  bankCache = { at: Date.now(), value };
  return value;
}
export async function previewAccountName(
  input: {
    type: "mobile_money" | "bank";
    bankCode: string;
    accountNumber: string;
  },
  provider: PaystackClient = configuredPaystack(),
) {
  const value = payoutMethodInputSchema.parse({
    type: input.type,
    bankCode: input.bankCode,
    accountNumber: input.accountNumber,
  });
  const accountNumber =
    value.type === "mobile_money"
      ? "0" + value.accountNumber.slice(4)
      : value.accountNumber;
  try {
    const result = await provider.resolveAccount(accountNumber, value.bankCode);
    return { name: result.account_name, source: "resolve" as const };
  } catch (error) {
    if (value.type !== "mobile_money") throw error;
    const recipient = await provider.createRecipient({
      type: "mobile_money",
      name: "GigWura account verification",
      account_number: accountNumber,
      bank_code: value.bankCode,
    });
    if (!recipient.details.account_name) throw new DomainError("VALIDATION");
    return {
      name: recipient.details.account_name,
      source: "recipient" as const,
    };
  }
}
export async function addPayoutMethodInTx(
  tx: Transaction,
  userId: string,
  input: PayoutMethodInput,
  provider: PaystackClient = configuredPaystack(),
) {
  const value = confirmedPayoutMethodSchema.parse(input);
  await paymentDependencies().requireStepUp(userId, "payout_method", tx);
  const [u] = await tx
    .select()
    .from(users)
    .where(eq(users.id, userId))
    .for("update");
  if (u?.status !== "active") throw new DomainError("SUSPENDED");
  const canonical =
    value.type === "mobile_money"
      ? value.accountNumber.slice(1)
      : value.accountNumber;
  const accountNumber =
    value.type === "mobile_money"
      ? "0" + value.accountNumber.slice(4)
      : value.accountNumber;
  const hash = hashIdentifier(
    `${value.type}:${value.type === "bank" ? value.bankCode + ":" : ""}${canonical}`,
  );
  await tx.execute(
    sql`select pg_advisory_xact_lock(hashtextextended(${`payout-account:${hash}`},0))`,
  );
  const existing = await tx
    .select()
    .from(payoutMethods)
    .where(
      and(
        eq(payoutMethods.type, value.type),
        eq(payoutMethods.accountNumberHash, hash),
        isNull(payoutMethods.deletedAt),
      ),
    );
  const own = existing.find((m) => m.userId === userId);
  if (own) return { id: own.id, heldForReview: own.heldForReview };
  const resolved = await previewAccountName(value, provider);
  if (
    resolved.name.trim().normalize("NFKC").toLocaleUpperCase("en-GH") !==
    value.confirmedName.trim().normalize("NFKC").toLocaleUpperCase("en-GH")
  )
    throw new DomainError("VALIDATION");
  const [kyc] = await tx
    .select()
    .from(kycVerifications)
    .where(
      and(
        eq(kycVerifications.userId, userId),
        eq(kycVerifications.status, "verified"),
      ),
    )
    .orderBy(desc(kycVerifications.completedAt))
    .limit(1);
  const matched = Boolean(
    kyc?.verifiedName &&
    paymentDependencies().matchesVerifiedName(kyc.verifiedName, resolved.name),
  );
  const heldForReview = existing.length > 0 || !matched;
  const recipient = await provider.createRecipient({
    type: value.type === "bank" ? "ghipss" : "mobile_money",
    name: resolved.name,
    account_number: accountNumber,
    bank_code: value.bankCode,
  });
  const [prior] = await tx
    .select({ id: payoutMethods.id })
    .from(payoutMethods)
    .where(
      and(
        eq(payoutMethods.userId, userId),
        eq(payoutMethods.isDefault, true),
        isNull(payoutMethods.deletedAt),
      ),
    );
  const [method] = await tx
    .insert(payoutMethods)
    .values({
      userId,
      type: value.type,
      bankCode: value.bankCode,
      accountNumberMasked: `${"*".repeat(accountNumber.length - 4)}${accountNumber.slice(-4)}`,
      accountNumberHash: hash,
      accountName: resolved.name,
      recipientCode: recipient.recipient_code,
      isDefault: !prior,
      verifiedAt: heldForReview ? null : new Date(),
      heldForReview,
    })
    .returning();
  if (existing.length)
    await tx.insert(safetyEvents).values({
      type: "duplicate_payout_method",
      userId,
      refs: { payoutMethodId: method!.id },
      detail: { heldForReview: true },
    });
  await notify(
    tx,
    userId,
    "account_status",
    { state: "payout_method_added", payoutMethodId: method!.id },
    { email: true },
  );
  return { id: method!.id, heldForReview };
}
export function addPayoutMethod(userId: string, input: PayoutMethodInput) {
  return getDatabase().transaction((tx) =>
    addPayoutMethodInTx(tx, userId, input),
  );
}
export async function changePayoutMethod(
  tx: Transaction,
  userId: string,
  methodId: string,
  operation: "default" | "remove",
) {
  await paymentDependencies().requireStepUp(userId, "payout_method", tx);
  const [user] = await tx
    .select()
    .from(users)
    .where(eq(users.id, userId))
    .for("update");
  if (user?.status !== "active") throw new DomainError("SUSPENDED");
  const [method] = await tx
    .select()
    .from(payoutMethods)
    .where(
      and(
        eq(payoutMethods.id, methodId),
        eq(payoutMethods.userId, userId),
        isNull(payoutMethods.deletedAt),
      ),
    )
    .for("update");
  if (!method) throw new DomainError("FORBIDDEN");
  if (operation === "remove") {
    const active = await tx
      .select({ id: payouts.id })
      .from(payouts)
      .where(
        and(
          eq(payouts.payoutMethodId, method.id),
          sql`${payouts.status} in ('queued','processing','on_hold')`,
        ),
      )
      .limit(1);
    if (active.length) throw new DomainError("PAYOUT_ON_HOLD");
    await tx
      .update(payoutMethods)
      .set({ deletedAt: new Date(), isDefault: false })
      .where(eq(payoutMethods.id, method.id));
  } else {
    await tx
      .update(payoutMethods)
      .set({ isDefault: false })
      .where(eq(payoutMethods.userId, userId));
    await tx
      .update(payoutMethods)
      .set({ isDefault: true })
      .where(eq(payoutMethods.id, method.id));
  }
  await notify(
    tx,
    userId,
    "account_status",
    {
      state:
        operation === "remove"
          ? "payout_method_removed"
          : "payout_method_default",
    },
    { email: true },
  );
}
export const setDefault = (userId: string, methodId: string) =>
  getDatabase().transaction((tx) =>
    changePayoutMethod(tx, userId, methodId, "default"),
  );
export const removeMethod = (userId: string, methodId: string) =>
  getDatabase().transaction((tx) =>
    changePayoutMethod(tx, userId, methodId, "remove"),
  );
