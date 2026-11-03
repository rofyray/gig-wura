import { describe, it, expect } from "vitest";
import { safeAuthContinuation } from "./continuation";
describe("auth continuation", () => {
  it.each([
    "/admin",
    "/concierge/77777777-7777-4777-8777-777777777777",
    "/s/bookkeeping",
    "/s/bookkeeping?tier=basic",
    "/s/bookkeeping?tier=standard",
    "/s/bookkeeping?tier=premium",
  ])("keeps narrow local destination %s", (value) =>
    expect(safeAuthContinuation(value)).toBe(value),
  );
  it.each([
    null,
    [],
    "https://evil.test",
    "//evil.test/s/bookkeeping",
    "/\\evil.test",
    "/s/../settings",
    "/s/%2e%2e/settings",
    "/s/bookkeeping#anything",
    "/s/bookkeeping?tier=other",
    "/s/bookkeeping?tier=basic&next=//evil.test",
    "/s/bookkeeping?tier=basic?tier=premium",
    "/concierge/not-a-request",
    "/concierge/77777777-7777-4777-8777-777777777777?next=//evil.test",
    "/concierge/77777777-7777-4777-8777-777777777777#claim",
    "/concierge/77777777-7777-4777-8777-777777777777\n",
    "/settings",
    "/admin?next=//evil.test",
    "/admin/../settings",
    "/reset-password/confirm",
    "/s/bookkeeping\n",
  ])("rejects ambiguous or unrelated destination %j", (value) =>
    expect(safeAuthContinuation(value)).toBeNull(),
  );
});
