import { expect, it } from "vitest";
import {
  containsContactInfo,
  handleSchema,
  profileCompleteness,
  profilePatchSchema,
} from "./validation";
it("rejects server-owned profile fields and reserved handles", () => {
  for (const input of [
    { published: true },
    { kycStatus: "verified" },
    { applicationStatus: "approved" },
    { badges: [] },
    { stats: {} },
  ])
    expect(profilePatchSchema.safeParse(input).success).toBe(false);
  for (const handle of ["admin", "draft-123456789", "api", "a", "spaces here"])
    expect(handleSchema.safeParse(handle).success).toBe(false);
  expect(handleSchema.parse(" Efua-Books ")).toBe("efua-books");
});
it("requires a real handle and complete profile before submission", () => {
  const complete = {
    avatarPath: "owner/avatar.webp",
    handle: "efua-books",
    headline: "Bookkeeper",
    bio: "I help small businesses reconcile records, prepare reports and maintain accurate accounts.",
    categoryIds: ["accounting-finance"],
    skills: ["a", "b", "c"],
    languages: [{ code: "en", level: "native" }],
  };
  expect(profileCompleteness(complete, 1)).toEqual({
    complete: true,
    missing: [],
    percent: 100,
  });
  expect(
    profileCompleteness(
      {
        ...complete,
        handle: "draft-123456789",
        avatarPath: null,
        bio: "short",
      },
      0,
    ).missing,
  ).toEqual(["photo", "handle", "bio", "portfolio"]);
});
it("recognizes contact details without treating normal professional prose as contact information", () => {
  for (const value of [
    "Email me at efua@example.com",
    "Visit https://example.com",
    "Call +233 24 123 4567",
    "WhatsApp: 0241234567",
  ])
    expect(containsContactInfo(value)).toBe(true);
  expect(
    containsContactInfo(
      "I reconcile monthly records and build clear reports for small businesses.",
    ),
  ).toBe(false);
});

it("preserves omitted wizard sections instead of replacing them with schema defaults", () => {
  expect(profilePatchSchema.parse({ headline: "New headline" })).toEqual({
    headline: "New headline",
  });
});
