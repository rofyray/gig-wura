import { describe, it, expect } from "vitest";
import { milestone_state } from "../enums";
import { canTransition, assertTransition } from "./milestone";
const allowed: readonly string[] = [
  "scheduled>awaiting_funding",
  "scheduled>cancelled",
  "awaiting_funding>funding_pending",
  "awaiting_funding>cancelled",
  "funding_pending>funded",
  "funding_pending>awaiting_funding",
  "funded>submitted",
  "funded>in_dispute",
  "funded>refunded",
  "funded>partially_refunded",
  "submitted>revision_requested",
  "submitted>approved",
  "submitted>in_dispute",
  "submitted>refunded",
  "submitted>partially_refunded",
  "approved>released",
  "revision_requested>submitted",
  "revision_requested>in_dispute",
  "in_dispute>released",
  "in_dispute>refunded",
  "in_dispute>partially_refunded",
];
describe("milestone: PRD 03 §3", () => {
  for (const from of milestone_state)
    for (const to of milestone_state)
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
