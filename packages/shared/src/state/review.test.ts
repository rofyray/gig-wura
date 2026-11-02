import { describe, it, expect } from "vitest";
import { review_status } from "../enums";
import { canTransition, assertTransition } from "./review";
const allowed: readonly string[] = ["sealed>published", "published>hidden"];
describe("review: PRD 03 §3", () => {
  for (const from of review_status)
    for (const to of review_status)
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
