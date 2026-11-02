import { describe, expect, it } from "vitest";
import { z } from "zod";
import * as schemas from "./index";
const id = "10000000-0000-4000-8000-000000000001";
it("allows clearing optional profile rates while rejecting invalid money", () => {
  const patch = schemas.freelancerProfileDraftSchema.partial();
  for (const key of [
    "hourlyGuidePesewas",
    "projectFromPesewas",
    "monthlyFromPesewas",
  ]) {
    expect(patch.parse({ [key]: null })).toMatchObject({ [key]: null });
    expect(patch.safeParse({ [key]: -1 }).success).toBe(false);
    expect(patch.safeParse({ [key]: 1.5 }).success).toBe(false);
  }
});
const tier = {
  key: "basic",
  name: "Basic",
  summary: "Monthly books",
  pricePesewas: 5000,
  deliveryDays: 7,
  revisions: 1,
  features: ["Reconciliation"],
};
const service = {
  title: "Monthly bookkeeping",
  categoryId: "accounting-finance",
  subcategoryId: "bookkeeping",
  description: "Books",
  gallery: [{ path: `${id}/sample.webp`, kind: "image" }],
  tags: ["Books"],
  billing: "one_off",
  tiers: [tier],
  requirements: [],
};
const job = {
  title: "Monthly books",
  description: "Please reconcile our monthly accounts and prepare a report.",
  categoryId: "accounting-finance",
  subcategoryId: "bookkeeping",
  skills: [],
  contractType: "milestones",
  budgetKind: "fixed",
  budgetMinPesewas: 5000,
  budgetMaxPesewas: 5000,
  experienceLevel: "intermediate",
  visibility: "public",
  locationMode: "remote",
  languagePrefs: ["en"],
  attachments: [],
};
const terms = {
  title: "Monthly books",
  description: "Prepare monthly accounts and a report.",
  type: "milestones",
  revisionsPerDelivery: 1,
  milestones: [
    { title: "First report", amountPesewas: 5000, dueDate: "2026-12-01" },
  ],
};
const fixtures: {
  name: string;
  schema: z.ZodType;
  valid: object;
  invalid: object;
}[] = [
  {
    name: "client profile",
    schema: schemas.clientProfileDraftSchema,
    valid: { name: "Adjoa", entityType: "company", region: "greater-accra" },
    invalid: { name: "Adjoa", entityType: "company", region: "unknown" },
  },
  {
    name: "freelancer draft",
    schema: schemas.profileDraftSchema,
    valid: {
      handle: "kojo-kwame",
      headline: "Accountant",
      bio: "Books",
      languages: [],
      categoryIds: [],
      skills: [],
      tools: [],
      availability: { status: "available" },
    },
    invalid: { handle: "Bad Handle" },
  },
  {
    name: "service draft",
    schema: schemas.serviceDraftSchema,
    valid: service,
    invalid: { ...service, tiers: [tier, tier] },
  },
  {
    name: "job draft",
    schema: schemas.jobDraftSchema,
    valid: job,
    invalid: { ...job, budgetMaxPesewas: 4999 },
  },
  {
    name: "proposal",
    schema: schemas.proposalInputSchema,
    valid: {
      jobId: id,
      coverLetter: "I can reconcile your monthly books and prepare reports.",
      pricing: { kind: "monthly", amountPesewas: 5000 },
      timelineDays: 30,
    },
    invalid: {
      jobId: id,
      coverLetter: "short",
      pricing: { kind: "monthly", amountPesewas: 0 },
      timelineDays: 30,
    },
  },
  {
    name: "milestone offer",
    schema: schemas.contractTermsSchema,
    valid: terms,
    invalid: { ...terms, milestones: [] },
  },
  {
    name: "monthly offer",
    schema: schemas.contractTermsSchema,
    valid: {
      title: "Monthly books",
      description: "Prepare monthly accounts and a report.",
      type: "monthly",
      revisionsPerDelivery: 1,
      monthly: {
        amountPesewas: 5000,
        deliverables: ["Report"],
        firstCycleStartDate: "2026-12-01",
        noticeDays: 7,
      },
    },
    invalid: { ...terms, type: "monthly" },
  },
  {
    name: "delivery",
    schema: schemas.deliveryInputSchema,
    valid: { milestoneId: id, message: "The report is ready." },
    invalid: {
      milestoneId: id,
      message: "Ready",
      links: ["javascript:alert(1)"],
    },
  },
  {
    name: "review",
    schema: schemas.reviewInputSchema,
    valid: {
      contractId: id,
      direction: "client_to_freelancer",
      text: "The work was great.",
      ratings: { quality: 5, communication: 4, timeliness: 5, value: 4 },
    },
    invalid: {
      contractId: id,
      direction: "client_to_freelancer",
      text: "The work was great.",
      ratings: { quality: 6, communication: 4, timeliness: 5, value: 4 },
    },
  },
  {
    name: "report",
    schema: schemas.reportInputSchema,
    valid: {
      targetType: "user",
      targetId: id,
      reasonCode: "scam",
      details: "Asked me to pay outside GigWura",
    },
    invalid: {
      targetType: "user",
      targetId: id,
      reasonCode: "unknown",
      details: "Unknown",
    },
  },
  {
    name: "concierge",
    schema: schemas.conciergeRequestSchema,
    valid: {
      contact: { name: "Adjoa", phoneE164: "+233241234567", prefers: "call" },
      need: "I need bookkeeping help",
      categoryId: "accounting-finance",
    },
    invalid: {
      contact: { name: "Adjoa", prefers: "email" },
      need: "I need bookkeeping help",
      categoryId: "accounting-finance",
    },
  },
  {
    name: "mobile money",
    schema: schemas.payoutMethodInputSchema,
    valid: {
      type: "mobile_money",
      bankCode: "MTN",
      accountNumber: "+233241234567",
    },
    invalid: {
      type: "mobile_money",
      bankCode: "MTN",
      accountNumber: "0241234567",
    },
  },
  {
    name: "bank",
    schema: schemas.payoutMethodInputSchema,
    valid: { type: "bank", bankCode: "050", accountNumber: "1234567890" },
    invalid: { type: "bank", bankCode: "050", accountNumber: "1234" },
  },
];
describe.each(fixtures)("$name input", ({ schema, valid, invalid }) => {
  it("accepts its valid fixture", () =>
    expect(schema.safeParse(valid).success).toBe(true));
  it("rejects its invalid fixture", () =>
    expect(schema.safeParse(invalid).success).toBe(false));
  it("rejects server-owned fields", () =>
    expect(
      schema.safeParse({ ...valid, status: "approved", userId: id }).success,
    ).toBe(false));
});
it.each([-1, 0.5, Infinity, NaN, Number.MAX_SAFE_INTEGER + 1])(
  "rejects non-pesewa money %s",
  (amount) => {
    expect(schemas.pesewasSchema.safeParse(amount).success).toBe(false);
  },
);
it("rejects an unsafe aggregate even if each milestone is safe", () => {
  expect(
    schemas.contractTermsSchema.safeParse({
      ...terms,
      milestones: [
        { title: "One", amountPesewas: Number.MAX_SAFE_INTEGER },
        { title: "Two", amountPesewas: 1 },
      ],
    }).success,
  ).toBe(false);
});
it("enforces tier limits and ascending prices", () => {
  for (const patch of [
    { deliveryDays: 61 },
    { revisions: 11 },
    { features: Array(9).fill("Feature") },
  ])
    expect(
      schemas.serviceDraftSchema.safeParse({
        ...service,
        tiers: [{ ...tier, ...patch }],
      }).success,
    ).toBe(false);
  expect(
    schemas.serviceDraftSchema.safeParse({
      ...service,
      tiers: [tier, { ...tier, key: "premium", pricePesewas: 4000 }],
    }).success,
  ).toBe(false);
});
it("rejects invalid choice questions, onsite locations and monthly budgets", () => {
  expect(
    schemas.serviceDraftSchema.safeParse({
      ...service,
      requirements: [
        {
          id: "q1",
          type: "choice",
          prompt: "Choose",
          required: true,
          options: [],
        },
      ],
    }).success,
  ).toBe(false);
  expect(
    schemas.jobDraftSchema.safeParse({
      ...job,
      locationMode: "onsite_possible",
    }).success,
  ).toBe(false);
  expect(
    schemas.jobDraftSchema.safeParse({ ...job, contractType: "monthly" })
      .success,
  ).toBe(false);
});
it.each([
  "../secret",
  "a/../b",
  "/root",
  "https://example.com/file",
  "a\\b",
  "a/%2e%2e/b",
  "a/%2E./b",
  "a/%2f/b",
  "a/file?token=secret",
  "a/file#fragment",
  "a/\nfile",
])("rejects unsafe storage reference %s", (path) => {
  expect(schemas.storagePathSchema.safeParse(path).success).toBe(false);
});
