import { describe, it, expect } from "vitest";
import { kyc_status } from "../enums";
import { canTransition, assertTransition } from "./kyc";
const allowed: readonly string[] = [
  "none>initiated",
  "initiated>pending",
  "initiated>expired",
  "expired>initiated",
  "pending>verified",
  "pending>failed",
  "pending>manual_review",
  "manual_review>verified",
  "manual_review>failed",
  "failed>initiated",
];
describe("kyc: PRD 03 §3", () => {
  for (const from of kyc_status)
    for (const to of kyc_status)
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
