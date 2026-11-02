import { it, expect } from "vitest";
import fc from "fast-check";
import { bpsOf, fundingBreakdown, releaseBreakdown } from "./fees";
it("matches the approved GHS 1500 fee example", () => {
  expect(fundingBreakdown(150000, 195)).toEqual({
    milestone: 150000,
    processingFee: 2925,
    totalCharged: 152925,
  });
  expect(releaseBreakdown(150000, 1000)).toEqual({
    gross: 150000,
    platformFee: 15000,
    toFreelancer: 135000,
  });
});
it("rounds half up and avoids overflowing intermediate multiplication", () => {
  expect(bpsOf(1, 4999)).toBe(0);
  expect(bpsOf(1, 5000)).toBe(1);
  expect(bpsOf(Number.MAX_SAFE_INTEGER, 10000)).toBe(Number.MAX_SAFE_INTEGER);
  expect(bpsOf(100, 0)).toBe(0);
});
it.each([-1, 10001, 1.5, NaN, Infinity])("rejects invalid fee rate %s", (bps) =>
  expect(() => bpsOf(100, bps)).toThrow(),
);
it("rejects total overflow and invalid principal", () => {
  expect(() => fundingBreakdown(Number.MAX_SAFE_INTEGER, 1)).toThrow();
  expect(() => bpsOf(-1, 10)).toThrow();
});
it("conserves gross across 1000 amount/rate combinations", () =>
  fc.assert(
    fc.property(
      fc.integer({ min: 0, max: Number.MAX_SAFE_INTEGER }),
      fc.integer({ min: 0, max: 10000 }),
      (gross, bps) => {
        const result = releaseBreakdown(gross, bps);
        expect(BigInt(result.toFreelancer) + BigInt(result.platformFee)).toBe(
          BigInt(gross),
        );
      },
    ),
    { numRuns: 1000, seed: 20261101 },
  ));
