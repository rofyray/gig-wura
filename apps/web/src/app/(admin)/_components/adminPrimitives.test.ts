import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  SignedAmountCell,
  AmountCell,
  moneyConfirmationMatches,
  slaState,
} from "./primitives";
describe("admin primitives", () => {
  it("formats the exact amount in cedis", () => {
    expect(
      renderToStaticMarkup(createElement(AmountCell, { amount: 123456 })),
    ).toContain("GH₵ 1,234.56");
  });
  it.each([
    [-125, "−GH₵ 1.25"],
    [0, "GH₵ 0.00"],
    [125, "GH₵ 1.25"],
  ] as const)(
    "formats signed reconciliation difference %s",
    (amount, expected) => {
      expect(
        renderToStaticMarkup(createElement(SignedAmountCell, { amount })),
      ).toContain(expected);
    },
  );
  it("requires exact decimal confirmation above GH₵ 1000", () => {
    expect(moneyConfirmationMatches(100000, "")).toBe(true);
    expect(moneyConfirmationMatches(100001, "")).toBe(false);
    expect(moneyConfirmationMatches(100001, "1000.01")).toBe(true);
    expect(moneyConfirmationMatches(100001, "1000.010")).toBe(false);
    expect(moneyConfirmationMatches(100001, "1000")).toBe(false);
  });
  it("has deterministic SLA thresholds using server time", () => {
    const now = new Date("2026-11-02T00:00:00Z");
    expect(slaState(now, now)).toBe("overdue");
    expect(slaState(new Date(now.getTime() + 3600000), now)).toBe("soon");
    expect(slaState(new Date(now.getTime() + 3600001), now)).toBe("onTime");
  });
});
