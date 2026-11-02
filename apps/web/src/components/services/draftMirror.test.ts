import { expect, it } from "vitest";
import { serviceMirrorSchema } from "./draftMirror";
import { serviceSaveDraftSchema } from "@gigwura/shared/schemas/marketplace";
it("recovers incomplete offline typing without approving it for server persistence", () => {
  const value = {
    title: "Unfinished",
    categoryId: "accounting-finance",
    subcategoryId: "bookkeeping",
    description: "",
    gallery: [],
    tags: [],
    billing: "one_off",
    tiers: [
      {
        key: "basic",
        name: "Basic",
        summary: "",
        pricePesewas: 20000,
        deliveryDays: 0,
        revisions: 1,
        features: [""],
      },
      {
        key: "standard",
        name: "Standard",
        summary: "",
        pricePesewas: 10000,
        deliveryDays: 7,
        revisions: 1,
        features: [""],
      },
    ],
    requirements: [
      {
        id: "brief",
        type: "choice",
        prompt: "",
        required: true,
        options: ["", ""],
      },
    ],
  };
  expect(serviceMirrorSchema.parse(value)).toEqual(value);
  expect(serviceSaveDraftSchema.safeParse(value).success).toBe(false);
  expect(
    serviceMirrorSchema.safeParse({ ...value, status: "published" }).success,
  ).toBe(false);
});
