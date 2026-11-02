import { describe, expect, it } from "vitest";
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
