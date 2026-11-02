import { describe, it, expect } from "vitest";
import { dispute_state } from "../enums";
import { canTransition, assertTransition } from "./dispute";
const allowed: readonly string[] = [
  "open>awaiting_response",
  "awaiting_response>under_review",
  "under_review>decided",
  "decided>closed",
];
describe("dispute: PRD 03 §3", () => {
  for (const from of dispute_state)
    for (const to of dispute_state)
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
