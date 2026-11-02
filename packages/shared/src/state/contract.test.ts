import { describe, it, expect } from "vitest";
import { contract_state } from "../enums";
import { canTransition, assertTransition } from "./contract";
const allowed: readonly string[] = [
  "awaiting_requirements>active",
  "awaiting_requirements>cancelled",
  "active>paused",
  "active>in_dispute",
  "active>completed",
  "active>ended",
  "active>cancelled",
  "paused>active",
  "paused>in_dispute",
  "paused>ended",
  "paused>cancelled",
  "in_dispute>active",
  "in_dispute>completed",
  "in_dispute>ended",
];
describe("contract: PRD 03 §3", () => {
  for (const from of contract_state)
    for (const to of contract_state)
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
