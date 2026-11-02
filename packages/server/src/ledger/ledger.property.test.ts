import { expect, it } from "vitest";
import fc from "fast-check";
import {
  fundPostings,
  releasePostings,
  clearPostings,
  payoutInitPostings,
  payoutSuccessPostings,
  payoutFailPostings,
  refundInitPostings,
  refundProcessedPostings,
  refundFailedPostings,
  payoutReversalPostings,
  type Posting,
} from "./postings";
import { fundingBreakdown, releaseBreakdown } from "@gigwura/shared/fees";
it("conserves cash, liabilities and fees through 1000 randomized money lifecycles", () => {
  fc.assert(
    fc.property(
      fc.integer({ min: 1000, max: 5000000 }),
      fc.integer({ min: 0, max: 10000 }),
      fc.integer({ min: 0, max: 10000 }),
      fc.boolean(),
      fc.boolean(),
      fc.boolean(),
      (gross, processingBps, platformBps, refund, fail, reverse) => {
        const accounts = new Map<string, number>();
        const post = (rows: Posting[]) => {
          expect(
            rows.reduce((s, p) => s + p.debitPesewas - p.creditPesewas, 0),
          ).toBe(0);
          for (const p of rows) {
            const normal = /^(cash|expense):/.test(p.accountId);
            accounts.set(
              p.accountId,
              (accounts.get(p.accountId) ?? 0) +
                (normal ? 1 : -1) * (p.debitPesewas - p.creditPesewas),
            );
          }
          for (const [id, b] of accounts)
            if (/^(hold|wallet|refunds|suspense):/.test(id))
              expect(b).toBeGreaterThanOrEqual(0);
          const liabilities = [...accounts]
            .filter(([id]) => /^(hold|wallet|refunds|suspense):/.test(id))
            .reduce((s, [, v]) => s + v, 0);
          const revenue = [...accounts]
            .filter(([id]) => id.startsWith("revenue:"))
            .reduce((s, [, v]) => s + v, 0);
          const expenses = [...accounts]
            .filter(([id]) => id.startsWith("expense:"))
            .reduce((s, [, v]) => s + v, 0);
          expect(accounts.get("cash:paystack")).toBe(
            liabilities + revenue - expenses,
          );
        };
        const b = fundingBreakdown(gross, processingBps),
          r = releaseBreakdown(gross, platformBps);
        post(
          fundPostings(
            {
              milestoneId: "m",
              amountPesewas: gross,
              processingFeePesewas: b.processingFee,
              totalPesewas: b.totalCharged,
            },
            Math.min(100, b.totalCharged),
          ),
        );
        if (refund) {
          post(refundInitPostings("m", gross));
          post(
            fail
              ? refundFailedPostings("m", gross)
              : refundProcessedPostings(gross),
          );
          return;
        }
        post(releasePostings("m", "u", gross, platformBps));
        if (r.toFreelancer === 0) return;
        post(clearPostings("u", r.toFreelancer));
        const p = {
          userId: "u",
          amountPesewas: r.toFreelancer,
          transferFeePesewas: 100,
        };
        post(payoutInitPostings(p));
        post(fail ? payoutFailPostings(p) : payoutSuccessPostings(p));
        if (!fail && reverse) post(payoutReversalPostings(p));
      },
    ),
    { numRuns: 1000 },
  );
});
