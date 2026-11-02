import { pesewas } from "@gigwura/shared/money";
import { releaseBreakdown } from "@gigwura/shared/fees";
export type Posting = {
  accountId: string;
  debitPesewas: number;
  creditPesewas: number;
};
const debit = (accountId: string, amount: number): Posting => ({
  accountId,
  debitPesewas: pesewas(amount),
  creditPesewas: 0,
});
const credit = (accountId: string, amount: number): Posting => ({
  accountId,
  debitPesewas: 0,
  creditPesewas: pesewas(amount),
});
const nonzero = (rows: Posting[]) =>
  rows.filter((p) => p.debitPesewas || p.creditPesewas);
export const fundPostings = (
  p: {
    milestoneId: string;
    amountPesewas: number;
    processingFeePesewas: number;
    totalPesewas: number;
  },
  fee: number,
  target = `hold:${p.milestoneId}`,
) =>
  nonzero([
    debit("cash:paystack", p.totalPesewas - fee),
    debit("expense:paystack_collection_fees", fee),
    credit(target, p.amountPesewas),
    credit("revenue:processing_fee", p.processingFeePesewas),
  ]);
export function releasePostings(
  milestoneId: string,
  userId: string,
  gross: number,
  bps: number,
) {
  const b = releaseBreakdown(gross, bps);
  return nonzero([
    debit(`hold:${milestoneId}`, gross),
    credit(`wallet:${userId}:clearing`, b.toFreelancer),
    credit("revenue:platform_fee", b.platformFee),
  ]);
}
export const clearPostings = (userId: string, amount: number) => [
  debit(`wallet:${userId}:clearing`, amount),
  credit(`wallet:${userId}:available`, amount),
];
export const payoutInitPostings = (p: {
  userId: string;
  amountPesewas: number;
}) => [
  debit(`wallet:${p.userId}:available`, p.amountPesewas),
  credit(`wallet:${p.userId}:in_transit`, p.amountPesewas),
];
export const payoutSuccessPostings = (p: {
  userId: string;
  amountPesewas: number;
  transferFeePesewas: number;
}) =>
  nonzero([
    debit(`wallet:${p.userId}:in_transit`, p.amountPesewas),
    credit("cash:paystack", p.amountPesewas),
    debit("expense:transfer_fees", p.transferFeePesewas),
    credit("cash:paystack", p.transferFeePesewas),
  ]);
export const payoutFailPostings = (p: {
  userId: string;
  amountPesewas: number;
}) => [
  debit(`wallet:${p.userId}:in_transit`, p.amountPesewas),
  credit(`wallet:${p.userId}:available`, p.amountPesewas),
];
export const payoutReversalPostings = (p: {
  userId: string;
  amountPesewas: number;
}) => [
  debit("cash:paystack", p.amountPesewas),
  credit(`wallet:${p.userId}:available`, p.amountPesewas),
];
export const refundInitPostings = (
  milestoneId: string,
  amount: number,
  source = `hold:${milestoneId}`,
) => [debit(source, amount), credit("refunds:payable", amount)];
export const refundProcessedPostings = (amount: number) => [
  debit("refunds:payable", amount),
  credit("cash:paystack", amount),
];
export const refundFailedPostings = (
  milestoneId: string,
  amount: number,
  target = `hold:${milestoneId}`,
) => [debit("refunds:payable", amount), credit(target, amount)];
