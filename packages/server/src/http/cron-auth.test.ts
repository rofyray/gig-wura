import { it, expect } from "vitest";
import { isCronAuthorized } from "./cron-auth";
it("fails closed and requires exact bearer", () => {
  const s = "a".repeat(32);
  expect(isCronAuthorized(null, s)).toBe(false);
  expect(isCronAuthorized("Bearer " + s, undefined)).toBe(false);
  expect(isCronAuthorized("Bearer x", "x")).toBe(false);
  expect(isCronAuthorized("Bearer " + s, s)).toBe(true);
  expect(isCronAuthorized("Bearer " + "b".repeat(32), s)).toBe(false);
});
