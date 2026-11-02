import { DomainError } from "./errors";
import { fromInteger, pesewas, sumPesewas } from "./money";
export function bpsOf(amount: number, bps: number) {
  if (!Number.isSafeInteger(bps) || bps < 0 || bps > 10000)
    throw new DomainError("AMOUNT_OUT_OF_RANGE");
  return fromInteger((BigInt(pesewas(amount)) * BigInt(bps) + 5000n) / 10000n);
}
export function fundingBreakdown(
  milestonePesewas: number,
  processingFeeBps: number,
) {
  const milestone = pesewas(milestonePesewas),
    processingFee = bpsOf(milestone, processingFeeBps);
  return {
    milestone,
    processingFee,
    totalCharged: sumPesewas([milestone, processingFee]),
  };
}
export function releaseBreakdown(
  milestonePesewas: number,
  platformFeeBps: number,
) {
  const gross = pesewas(milestonePesewas),
    platformFee = bpsOf(gross, platformFeeBps);
  return { gross, platformFee, toFreelancer: pesewas(gross - platformFee) };
}
