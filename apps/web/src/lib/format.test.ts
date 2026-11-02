import { it, expect } from "vitest";
import { formatGHS, formatDate } from "./format";
it("formats cedis and Accra dates", () => {
  expect(formatGHS(125000)).toBe("GH₵ 1,250.00");
  expect(formatDate("2026-11-12T23:59:00Z")).toBe("12 Nov 2026");
});
