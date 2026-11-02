import { z } from "zod";
import { contractTermsSchema } from "@gigwura/shared/schemas/contracts";
import { DomainError } from "@gigwura/shared/errors";
export const sendOfferSchema = z.discriminatedUnion("source", [
  z.strictObject({
    source: z.literal("proposal"),
    proposalId: z.uuid(),
    terms: contractTermsSchema,
  }),
  z.strictObject({
    source: z.literal("custom_offer"),
    clientId: z.uuid(),
    serviceId: z.uuid().optional(),
    terms: contractTermsSchema,
  }),
  z.strictObject({
    source: z.literal("concierge"),
    clientId: z.uuid(),
    freelancerId: z.uuid(),
    conciergeRequestId: z.uuid(),
    terms: contractTermsSchema,
  }),
]);
export type SendOfferInput = z.input<typeof sendOfferSchema>;
export function validateTerms(
  raw: unknown,
  config: {
    limits: { min_milestone_pesewas: number; max_milestone_pesewas: number };
    timers: { retainer_notice_days: number };
  },
  today: string,
) {
  const terms = contractTermsSchema.parse(raw);
  const amounts =
    terms.type === "monthly"
      ? [terms.monthly.amountPesewas]
      : terms.milestones.map((m) => m.amountPesewas);
  if (
    amounts.some(
      (n) =>
        n < config.limits.min_milestone_pesewas ||
        n > config.limits.max_milestone_pesewas,
    )
  )
    throw new DomainError("AMOUNT_OUT_OF_RANGE");
  if (
    terms.type === "monthly" &&
    (terms.monthly.firstCycleStartDate < today ||
      terms.monthly.noticeDays < config.timers.retainer_notice_days)
  )
    throw new DomainError("VALIDATION");
  return terms;
}
export function defaultMilestoneSplit(amount: number) {
  if (!Number.isSafeInteger(amount) || amount < 2)
    throw new DomainError("AMOUNT_OUT_OF_RANGE");
  const first = Math.floor(amount / 2);
  return [first, amount - first] as const;
}
export const monthlySchema = z.object({
  amount_pesewas: z.number().int().positive(),
  deliverables: z.array(z.string()),
  notice_days: z.number().int().positive(),
  cycle_count: z.number().int().positive(),
  next_cycle_start_date: z.iso.date(),
  paused_at: z.string().nullable(),
  ends_after_cycle: z.number().int().positive().nullable(),
});
export const dateOnly = (date: Date) => date.toISOString().slice(0, 10);
export const dateFrom = (date: string) => new Date(`${date}T00:00:00.000Z`);
export const shiftDays = (date: Date, days: number) =>
  new Date(date.getTime() + days * 86400000);
export function cycleDates(start: string) {
  const at = dateFrom(start),
    day = at.getUTCDate();
  at.setUTCDate(1);
  at.setUTCMonth(at.getUTCMonth() + 1);
  const end = new Date(
    Date.UTC(at.getUTCFullYear(), at.getUTCMonth() + 1, 0),
  ).getUTCDate();
  at.setUTCDate(Math.min(day, end));
  return { start, end: dateOnly(shiftDays(at, -1)), next: dateOnly(at) };
}
