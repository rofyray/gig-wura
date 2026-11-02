import { describe, it, expect } from "vitest";
import { offer_status } from "../enums";
import { canTransition, assertTransition } from "./offer";
const allowed: readonly string[] = [
  "sent>accepted",
  "sent>declined",
  "sent>withdrawn",
  "sent>expired",
];
describe("offer: PRD 03 §3", () => {
  for (const from of offer_status)
    for (const to of offer_status)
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
