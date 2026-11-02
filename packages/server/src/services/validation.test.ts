import { describe, it, expect } from "vitest";
import { serviceSlug } from "./validation";
import { nextMonth } from "./order";
import {
  serviceDraftSchema,
  serviceSaveDraftSchema,
} from "@gigwura/shared/schemas/marketplace";
const draft = {
  title: "Monthly bookkeeping for shops",
  categoryId: "accounting-finance",
  subcategoryId: "bookkeeping",
  description: "Careful monthly accounts",
  gallery: [],
  tags: [],
  billing: "one_off",
  tiers: [
    {
      key: "basic",
      name: "Basic",
      summary: "Reconcile one month",
      pricePesewas: 10000,
      deliveryDays: 7,
      revisions: 1,
      features: ["Accounts"],
    },
  ],
  requirements: [],
};
describe("service drafts and URLs", () => {
  it("permits first draft before owned upload but refuses submission without gallery", () => {
    expect(serviceSaveDraftSchema.safeParse(draft).success).toBe(true);
    expect(serviceDraftSchema.safeParse(draft).success).toBe(false);
    expect(
      serviceSaveDraftSchema.safeParse({ ...draft, tiers: [] }).success,
    ).toBe(false);
  });
  it("retains tier ordering and rejects client-owned status injection", () => {
    expect(
      serviceSaveDraftSchema.safeParse({ ...draft, status: "published" })
        .success,
    ).toBe(false);
    expect(
      serviceSaveDraftSchema.safeParse({
        ...draft,
        tiers: [
          ...draft.tiers,
          { ...draft.tiers[0], key: "premium", pricePesewas: 9000 },
        ],
      }).success,
    ).toBe(false);
  });
  it("uses stable URL-safe suffixes and handles a non-latin title", () => {
    expect(serviceSlug("Café accounts / Accra", "a1b2")).toBe(
      "cafe-accounts-accra-a1b2",
    );
    expect(serviceSlug("会計サービス", "ab12")).toBe("service-ab12");
  });
  it("clamps monthly cycle dates to February and preserves UTC time", () => {
    expect(nextMonth(new Date("2028-01-31T10:30:00Z")).toISOString()).toBe(
      "2028-02-29T10:30:00.000Z",
    );
    expect(nextMonth(new Date("2027-12-31T00:00:00Z")).toISOString()).toBe(
      "2028-01-31T00:00:00.000Z",
    );
  });
});
