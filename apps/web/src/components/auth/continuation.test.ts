import { describe, it, expect } from "vitest";
import { safeServiceContinuation } from "./continuation";
describe("service auth continuation", () => {
  it.each([
    "/s/bookkeeping",
    "/s/bookkeeping?tier=basic",
    "/s/bookkeeping?tier=standard",
    "/s/bookkeeping?tier=premium",
  ])("keeps narrow local destination %s", (value) =>
    expect(safeServiceContinuation(value)).toBe(value),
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
    "/settings",
    "/reset-password/confirm",
    "/s/bookkeeping\n",
  ])("rejects ambiguous or unrelated destination %j", (value) =>
    expect(safeServiceContinuation(value)).toBeNull(),
  );
});
