import { describe, it, expect } from "vitest";
import { proposalPricing, readPricing } from "./pricing";
import {
  jobDraftSchema,
  proposalInputSchema,
} from "@gigwura/shared/schemas/marketplace";
describe("proposal pricing", () => {
  it("rounds each milestone exactly like release and persists canonical snake-case fields", () => {
    const value = proposalPricing(
      {
        kind: "milestones",
        milestones: [
          { title: "First delivery", amountPesewas: 10005 },
          { title: "Final delivery", amountPesewas: 10005, dueInDays: 7 },
        ],
      },
      1000,
      100000,
      1000,
    );
    expect(value.feePreview).toEqual({
      platform_fee_bps: 1000,
      net_pesewas: 18008,
      gross_pesewas: 20010,
    });
    expect(value.pricing).toEqual({
      kind: "milestones",
      milestones: [
        { title: "First delivery", amount_pesewas: 10005 },
        { title: "Final delivery", amount_pesewas: 10005, due_in_days: 7 },
      ],
    });
    expect(readPricing(value.pricing)).toEqual({
      kind: "milestones",
      milestones: [
        { title: "First delivery", amountPesewas: 10005 },
        { title: "Final delivery", amountPesewas: 10005, dueInDays: 7 },
      ],
    });
  });
  it("rejects individual under-minimum milestones even when total meets the limit", () =>
    expect(() =>
      proposalPricing(
        {
          kind: "milestones",
          milestones: [
            { title: "First", amountPesewas: 999 },
            { title: "Final", amountPesewas: 9000 },
          ],
        },
        1000,
        100000,
        1000,
      ),
    ).toThrow());
  it("monthly fee preview has the same gross and net as release", () =>
    expect(
      proposalPricing(
        { kind: "monthly", amountPesewas: 500000 },
        1000,
        1000000,
        1000,
      ).feePreview,
    ).toEqual({
      platform_fee_bps: 1000,
      net_pesewas: 450000,
      gross_pesewas: 500000,
    }));
  it("rejects more than six milestones at input boundary", () =>
    expect(
      proposalInputSchema.shape.pricing.safeParse({
        kind: "milestones",
        milestones: Array.from({ length: 7 }, () => ({
          title: "Delivery",
          amountPesewas: 10000,
        })),
      }).success,
    ).toBe(false));
  it("rejects reversed ranges and mismatched monthly budgets", () => {
    const draft = {
      title: "Organize customer support records",
      description:
        "Organize customer support records and produce a clear weekly summary for the management team.",
      categoryId: "admin-va",
      subcategoryId: "general-va",
      skills: [],
      contractType: "monthly",
      budgetKind: "fixed",
      budgetMinPesewas: 100000,
      budgetMaxPesewas: 100000,
      experienceLevel: "entry",
      visibility: "public",
      locationMode: "remote",
      languagePrefs: [],
      attachments: [],
    };
    expect(jobDraftSchema.safeParse(draft).success).toBe(false);
    expect(
      jobDraftSchema.safeParse({
        ...draft,
        contractType: "milestones",
        budgetKind: "range",
        budgetMaxPesewas: 1,
      }).success,
    ).toBe(false);
  });
});
