import {
  proposalInputSchema,
  type ProposalInput,
} from "@gigwura/shared/schemas/marketplace";
import { releaseBreakdown } from "@gigwura/shared/fees";
import { sumPesewas } from "@gigwura/shared/money";
import { DomainError } from "@gigwura/shared/errors";
import { z } from "zod";
export function proposalPricing(
  input: ProposalInput["pricing"],
  minimum: number,
  maximum: number,
  feeBps: number,
) {
  const amounts =
    input.kind === "monthly"
      ? [input.amountPesewas]
      : input.milestones.map((m) => m.amountPesewas);
  if (amounts.some((n) => n < minimum || n > maximum))
    throw new DomainError("AMOUNT_OUT_OF_RANGE");
  const parts = amounts.map((n) => releaseBreakdown(n, feeBps));
  return {
    pricing:
      input.kind === "monthly"
        ? { kind: input.kind, amount_pesewas: input.amountPesewas }
        : {
            kind: input.kind,
            milestones: input.milestones.map((m) => ({
              title: m.title,
              amount_pesewas: m.amountPesewas,
              ...(m.dueInDays ? { due_in_days: m.dueInDays } : {}),
            })),
          },
    feePreview: {
      platform_fee_bps: feeBps,
      net_pesewas: sumPesewas(parts.map((p) => p.toFreelancer)),
      gross_pesewas: sumPesewas(amounts),
    },
  };
}
export function readPricing(value: unknown): ProposalInput["pricing"] {
  const stored = z
    .discriminatedUnion("kind", [
      z.object({ kind: z.literal("monthly"), amount_pesewas: z.number() }),
      z.object({
        kind: z.literal("milestones"),
        milestones: z.array(
          z.object({
            title: z.string(),
            amount_pesewas: z.number(),
            due_in_days: z.number().optional(),
          }),
        ),
      }),
    ])
    .parse(value);
  return proposalInputSchema.shape.pricing.parse(
    stored.kind === "monthly"
      ? { kind: stored.kind, amountPesewas: stored.amount_pesewas }
      : {
          kind: stored.kind,
          milestones: stored.milestones.map((m) => ({
            title: m.title,
            amountPesewas: m.amount_pesewas,
            ...(m.due_in_days ? { dueInDays: m.due_in_days } : {}),
          })),
        },
  );
}
