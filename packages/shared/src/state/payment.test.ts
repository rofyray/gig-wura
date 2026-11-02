import { describe, it, expect } from "vitest";
import { payment_status } from "../enums";
import { canTransition, assertTransition } from "./payment";
const allowed: readonly string[] = [
  "initialized>pending",
  "pending>success",
  "pending>failed",
  "pending>abandoned",
  "success>reversed",
];
describe("payment: PRD 03 §3", () => {
  for (const from of payment_status)
    for (const to of payment_status)
      it(`${from} → ${to}`, () => {
        const expected = allowed.includes(`${from}>${to}`);
        expect(canTransition(from, to)).toBe(expected);
        if (expected) expect(() => assertTransition(from, to)).not.toThrow();
        else
          expect(() => assertTransition(from, to)).toThrow(
            "ILLEGAL_TRANSITION",
          );
      });
});
