import { expect, it } from "vitest";
import {
  serviceMirrorSchema,
  restoreServiceMirror,
  encodeServiceMirror,
} from "./draftMirror";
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

it("does not replay acknowledged device A data or an offline mirror over device B's newer save", () => {
  const draft = serviceMirrorSchema.parse({
    title: "Service from device A",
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
        summary: "Accounts",
        pricePesewas: 10000,
        deliveryDays: 7,
        revisions: 1,
        features: ["Accounts"],
      },
    ],
    requirements: [],
  });
  const versionA = "2026-11-02T10:00:00.000Z",
    versionB = "2026-11-02T11:00:00.000Z";
  expect(encodeServiceMirror(draft, draft, versionA)).toBeNull();
  const unsaved = { ...draft, description: "Offline device A edit" };
  const mirror = encodeServiceMirror(unsaved, draft, versionA)!;
  expect(restoreServiceMirror(mirror, versionA)).toEqual(unsaved);
  expect(restoreServiceMirror(mirror, versionB)).toBeNull();
  expect(restoreServiceMirror(JSON.stringify({ draft }), versionB)).toBeNull();
});
