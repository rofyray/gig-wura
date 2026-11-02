import { describe, expect, it } from "vitest";
import { auditQuerySchema } from "./audit";
import { taxonomySchema } from "./taxonomy";
import { userSearchSchema } from "./users";
import { redactAudit } from "./action";
import { adminNavigation, hasScope } from "./context";
describe("admin privacy and navigation", () => {
  it("redacts nested credentials, ID and payment data and free text contacts", () => {
    const value = redactAudit({
      token: "secret",
      nested: {
        ghanaCard: "GHA-123",
        account_number: "1234567890",
        email: "a@example.test",
        status: "active",
      },
      description: "email a@example.test or +233 555 123 456",
    });
    const text = JSON.stringify(value);
    expect(text).not.toMatch(/secret|GHA-123|1234567890|a@example/);
    expect(text).toContain("active");
  });
  it("shows only allowed navigation and makes super a superset", () => {
    expect(
      adminNavigation
        .filter((i) => hasScope(["finance"], i.scope))
        .map((i) => i.key),
    ).toEqual(["payments", "config"]);
    expect(adminNavigation.every((i) => hasScope(["super"], i.scope))).toBe(
      true,
    );
    expect(adminNavigation.some((i) => hasScope([], i.scope))).toBe(false);
  });
});

it("normalizes native GET blanks and rejects invalid nonempty filters", () => {
  expect(
    auditQuerySchema.parse({ actor: "", from: "", to: "", action: "note.add" }),
  ).toMatchObject({ action: "note.add", page: 1 });
  for (const input of [
    { actor: "invalid" },
    { from: "not-a-date" },
    { from: "2026-11-02", to: "2026-01-01" },
    { page: "1.5" },
  ])
    expect(auditQuerySchema.safeParse(input).success).toBe(false);
  expect(
    userSearchSchema.parse({
      status: "",
      mode: "freelancer",
      kyc: "verified",
      application: "approved",
      flagged: "on",
      page: "2",
    }),
  ).toMatchObject({
    mode: "freelancer",
    kyc: "verified",
    application: "approved",
    flagged: true,
    page: 2,
  });
  expect(userSearchSchema.safeParse({ status: "unknown" }).success).toBe(false);
});
it("distinguishes template structural IDs from translatable copy keys", () => {
  const valid = {
    kind: "template",
    id: "bookkeeping-job-1",
    templateKind: "job",
    subcategoryId: "bookkeeping",
    titleKey: "templates.bookkeeping.job1.title",
    body: {
      categoryId: "accounting-finance",
      subcategoryId: "bookkeeping",
      descriptionKey: "templates.bookkeeping.job1.body",
    },
    reason: "update template example",
  };
  expect(taxonomySchema.safeParse(valid).success).toBe(true);
  expect(
    taxonomySchema.safeParse({
      ...valid,
      body: { ...valid.body, descriptionKey: "Untranslated text" },
    }).success,
  ).toBe(false);
  expect(
    taxonomySchema.safeParse({
      ...valid,
      body: { ...valid.body, categoryId: "invalid structural ID" },
    }).success,
  ).toBe(false);
});
