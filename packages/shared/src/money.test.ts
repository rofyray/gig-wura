import { describe, it, expect } from "vitest";
import {
  pesewas,
  toPesewas,
  fromPesewas,
  sumPesewas,
  formatGHS,
  fromInteger,
} from "./money";
describe("integer money", () => {
  it.each([
    ["0", 0],
    ["0.01", 1],
    ["12.5", 1250],
    ["12.50", 1250],
    ["90071992547409.91", Number.MAX_SAFE_INTEGER],
    [1.01, 101],
  ])("converts %s", (value, expected) =>
    expect(toPesewas(value)).toBe(expected),
  );
  it.each([
    "",
    "-1",
    "1.001",
    "1e3",
    " 1",
    "1 ",
    "NaN",
    "Infinity",
    "90071992547409.92",
    -1,
    NaN,
    Infinity,
    0.1 + 0.2,
  ])("rejects ambiguous or unsafe GHS %s", (value) =>
    expect(() => toPesewas(value)).toThrow("AMOUNT_OUT_OF_RANGE"),
  );
  it.each([-1, 1.1, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1])(
    "rejects invalid pesewas %s",
    (value) => expect(() => pesewas(value)).toThrow(),
  );
  it("formats without float arithmetic", () => {
    expect(fromPesewas(0)).toBe("0.00");
    expect(fromPesewas(1251)).toBe("12.51");
    expect(formatGHS(125000)).toBe("GH₵ 1,250.00");
    expect(fromPesewas(Number.MAX_SAFE_INTEGER)).toBe("90071992547409.91");
  });
  it("sums safely", () => {
    expect(sumPesewas([])).toBe(0);
    expect(sumPesewas([100, 1])).toBe(101);
    expect(() => sumPesewas([Number.MAX_SAFE_INTEGER, 1])).toThrow();
    expect(() => fromInteger(-1n)).toThrow();
  });
});
