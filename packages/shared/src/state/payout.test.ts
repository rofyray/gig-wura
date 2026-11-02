import { describe, it, expect } from "vitest";
import { payout_status } from "../enums";
import { canTransition, assertTransition } from "./payout";
const allowed: readonly string[] = [
  "queued>processing",
  "queued>on_hold",
  "processing>success",
  "processing>failed",
  "processing>reversed",
  "on_hold>queued",
  "failed>queued",
  "reversed>queued",
];
describe("payout: PRD 03 §3", () => {
  for (const from of payout_status)
    for (const to of payout_status)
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
