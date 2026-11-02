import { expect, it } from "vitest";
import { defaultMilestoneSplit, cycleDates, validateTerms } from "./terms";
import { availableActions } from "./states";
it("splits odd pesewas exactly and clamps month end without timezone drift", () => {
  expect(defaultMilestoneSplit(10001)).toEqual([5000, 5001]);
  expect(cycleDates("2028-01-31")).toEqual({
    start: "2028-01-31",
    end: "2028-02-28",
    next: "2028-02-29",
  });
});
it("validates current notice, amount and start date against config", () => {
  const terms = {
    type: "monthly",
    title: "Monthly accounts",
    description: "Prepare and reconcile monthly accounts",
    revisionsPerDelivery: 1,
    monthly: {
      amountPesewas: 10000,
      deliverables: ["Reconciliation"],
      firstCycleStartDate: "2026-11-02",
      noticeDays: 7,
    },
  };
  const config = {
    limits: { min_milestone_pesewas: 5000, max_milestone_pesewas: 100000 },
    timers: { retainer_notice_days: 7 },
  };
  expect(validateTerms(terms, config, "2026-11-02")).toEqual(terms);
  expect(() => validateTerms(terms, config, "2026-11-03")).toThrow();
  expect(() =>
    validateTerms(
      terms,
      { ...config, timers: { retainer_notice_days: 14 } },
      "2026-11-02",
    ),
  ).toThrow();
});
it("only allows delivery after requirements, review for the client and revisions within allowance", () => {
  expect(
    availableActions(
      { state: "awaiting_requirements", revisionsPerDelivery: 1 },
      { state: "awaiting_funding", revisionsUsed: 0 },
      "client",
    ),
  ).toEqual(["fund"]);
  expect(
    availableActions(
      { state: "active", revisionsPerDelivery: 1 },
      { state: "funding_pending", revisionsUsed: 0 },
      "client",
    ),
  ).toEqual(["fund"]);
  expect(
    availableActions(
      { state: "awaiting_requirements", revisionsPerDelivery: 1 },
      { state: "funded", revisionsUsed: 0 },
      "freelancer",
    ),
  ).toEqual([]);
  expect(
    availableActions(
      { state: "awaiting_requirements", revisionsPerDelivery: 1 },
      { state: "funded", revisionsUsed: 0 },
      "client",
    ),
  ).toEqual(["requirements"]);
  expect(
    availableActions(
      { state: "active", revisionsPerDelivery: 1 },
      { state: "submitted", revisionsUsed: 1 },
      "client",
    ),
  ).toEqual(["approve", "refund"]);
  expect(
    availableActions(
      { state: "in_dispute", revisionsPerDelivery: 1 },
      { state: "submitted", revisionsUsed: 0 },
      "client",
    ),
  ).toEqual([]);
});
