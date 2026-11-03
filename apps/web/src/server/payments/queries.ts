import "server-only";
import { and, desc, eq, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import { notFound, redirect } from "next/navigation";
import {
  getDatabase,
  payments,
  milestones,
  contracts,
  users,
  payoutMethods,
  payouts,
  clearingItems,
  receipts,
  freelancerProfiles,
} from "@gigwura/db";
import { getSessionUser } from "../auth/session";
import { getPublicFeeConfig } from "@gigwura/server/securepay/config";
import { readFundingStatus } from "@gigwura/server/securepay/status";
import { listProviders } from "@gigwura/server/payouts/methods";
import { canReceivePayouts } from "@gigwura/server/payouts/eligibility";

export async function paymentUser() {
  const user = await getSessionUser();
  if (!user) redirect("/sign-in");
  return user;
}
export function pageNumber(value: string | string[] | undefined) {
  const parsed = z.coerce.number().int().min(1).max(10000).safeParse(value);
  return parsed.success ? parsed.data : 1;
}
export async function paymentReturn(reference: string) {
  const user = await paymentUser();
  const [row] = await getDatabase()
    .select({
      reference: payments.reference,
      milestoneId: milestones.id,
      contractId: contracts.id,
      paymentStatus: payments.status,
      milestoneState: milestones.state,
      amountPesewas: payments.amountPesewas,
      processingFeeBps: contracts.processingFeeBps,
      title: milestones.title,
      firstName: users.displayName,
    })
    .from(payments)
    .innerJoin(milestones, eq(milestones.id, payments.milestoneId))
    .innerJoin(contracts, eq(contracts.id, payments.contractId))
    .innerJoin(users, eq(users.id, contracts.freelancerId))
    .where(
      and(eq(payments.reference, reference), eq(payments.clientId, user.id)),
    );
  if (!row) notFound();
  return {
    user,
    row,
    initialStatus: (await readFundingStatus(user.id, reference))!,
    config: await getPublicFeeConfig(),
  };
}
export async function walletData(page: number) {
  const user = await paymentUser(),
    db = getDatabase();
  const mode =
    user.activeMode === "freelancer" && user.isFreelancer
      ? "freelancer"
      : "client";
  if (mode === "client") {
    const rows = await db
      .select({
        id: payments.id,
        reference: payments.reference,
        totalPesewas: payments.totalPesewas,
        status: payments.status,
        createdAt: payments.createdAt,
        title: milestones.title,
        receiptId: receipts.id,
      })
      .from(payments)
      .innerJoin(milestones, eq(milestones.id, payments.milestoneId))
      .leftJoin(
        receipts,
        and(eq(receipts.paymentId, payments.id), eq(receipts.kind, "payment")),
      )
      .where(eq(payments.clientId, user.id))
      .orderBy(desc(payments.createdAt), desc(payments.id))
      .limit(26)
      .offset((page - 1) * 25);
    return { mode, user, payments: rows } as const;
  }
  const [balanceRows, history, clearing, methods, profile, config, processing] =
    await Promise.all([
      db.execute(
        sql`select in_securepay_pesewas, clearing_pesewas, available_pesewas, paid_out_lifetime_pesewas from public.wallets where user_id=${user.id}`,
      ),
      db
        .select({
          id: payouts.id,
          amountPesewas: payouts.amountPesewas,
          status: payouts.status,
          createdAt: payouts.createdAt,
          holdReason: payouts.holdReason,
          method: payoutMethods.accountNumberMasked,
        })
        .from(payouts)
        .innerJoin(payoutMethods, eq(payoutMethods.id, payouts.payoutMethodId))
        .where(eq(payouts.userId, user.id))
        .orderBy(desc(payouts.createdAt), desc(payouts.id))
        .limit(26)
        .offset((page - 1) * 25),
      db
        .select({
          id: clearingItems.id,
          amountPesewas: clearingItems.amountPesewas,
          availableAt: clearingItems.availableAt,
        })
        .from(clearingItems)
        .where(
          and(
            eq(clearingItems.userId, user.id),
            eq(clearingItems.status, "clearing"),
          ),
        )
        .orderBy(clearingItems.availableAt)
        .limit(25),
      db
        .select({
          id: payoutMethods.id,
          isDefault: payoutMethods.isDefault,
          verifiedAt: payoutMethods.verifiedAt,
          heldForReview: payoutMethods.heldForReview,
          masked: payoutMethods.accountNumberMasked,
        })
        .from(payoutMethods)
        .where(
          and(
            eq(payoutMethods.userId, user.id),
            isNull(payoutMethods.deletedAt),
          ),
        ),
      db
        .select({ kyc: freelancerProfiles.kycStatus })
        .from(freelancerProfiles)
        .where(eq(freelancerProfiles.userId, user.id)),
      getPublicFeeConfig(),
      db
        .select({ id: payouts.id })
        .from(payouts)
        .where(
          and(eq(payouts.userId, user.id), eq(payouts.status, "processing")),
        )
        .limit(1),
    ]);
  const balance = z
    .object({
      in_securepay_pesewas: z.coerce.number().int().nonnegative(),
      clearing_pesewas: z.coerce.number().int().nonnegative(),
      available_pesewas: z.coerce.number().int().nonnegative(),
      paid_out_lifetime_pesewas: z.coerce.number().int().nonnegative(),
    })
    .parse(balanceRows[0]);
  const method = methods.find(
    (m) => m.isDefault && m.verifiedAt && !m.heldForReview,
  );
  const disabledReason = !canReceivePayouts(user)
    ? "wallet.hold.admin_review"
    : profile[0]?.kyc !== "verified"
      ? "wallet.hold.kyc_or_status"
      : !method
        ? "wallet.hold.method_unverified"
        : processing.length
          ? "wallet.withdraw.processing"
          : balance.available_pesewas < config.limits.transferMinPesewas
            ? "wallet.withdraw.minimum"
            : null;
  return {
    mode,
    user,
    balance,
    history,
    clearing,
    config,
    disabledReason,
    method: method?.masked ?? "",
  } as const;
}
export async function methodData() {
  const user = await paymentUser();
  if (!user.isFreelancer) notFound();
  const methods = await getDatabase()
    .select({
      id: payoutMethods.id,
      type: payoutMethods.type,
      bankCode: payoutMethods.bankCode,
      accountName: payoutMethods.accountName,
      masked: payoutMethods.accountNumberMasked,
      isDefault: payoutMethods.isDefault,
      heldForReview: payoutMethods.heldForReview,
    })
    .from(payoutMethods)
    .where(
      and(eq(payoutMethods.userId, user.id), isNull(payoutMethods.deletedAt)),
    )
    .orderBy(desc(payoutMethods.isDefault), payoutMethods.createdAt);
  let providers: Awaited<ReturnType<typeof listProviders>> = [],
    providerError = false;
  try {
    providers = await listProviders();
  } catch {
    providerError = true;
  }
  return {
    methods,
    providers: providers.map((p) => ({
      name: p.name,
      code: p.code,
      type: p.type,
    })),
    providerError,
    suspended: user.status !== "active",
  };
}
export async function receiptList(page: number, kind?: string) {
  const user = await paymentUser();
  const filter = z.enum(["payment", "payout", "refund"]).safeParse(kind);
  const rows = await getDatabase()
    .select({
      id: receipts.id,
      number: receipts.number,
      kind: receipts.kind,
      totalPesewas: receipts.totalPesewas,
      issuedAt: receipts.issuedAt,
    })
    .from(receipts)
    .where(
      and(
        eq(receipts.userId, user.id),
        filter.success ? eq(receipts.kind, filter.data) : undefined,
      ),
    )
    .orderBy(desc(receipts.issuedAt), desc(receipts.id))
    .limit(26)
    .offset((page - 1) * 25);
  return { user, rows, kind: filter.success ? filter.data : "all" };
}
export async function receiptDetail(id: string) {
  const user = await paymentUser();
  if (!z.uuid().safeParse(id).success) notFound();
  const [row] = await getDatabase()
    .select({
      receipt: receipts,
      owner: users.displayName,
      contractTitle: contracts.title,
    })
    .from(receipts)
    .innerJoin(users, eq(users.id, receipts.userId))
    .leftJoin(contracts, eq(contracts.id, receipts.contractId))
    .where(and(eq(receipts.id, id), eq(receipts.userId, user.id)));
  if (!row) notFound();
  const lines = z
    .array(
      z.object({
        labelKey: z.enum([
          "receipt.line.milestone",
          "receipt.line.processing",
          "receipt.line.gross",
          "receipt.line.platformFee",
          "receipt.line.net",
          "receipt.line.refund",
        ]),
        amountPesewas: z.number().int().safe(),
      }),
    )
    .parse(row.receipt.lines);
  return { user, ...row, lines };
}
