import { describe, it, expect } from "vitest";
import { proposal_status } from "../enums";
import { canTransition, assertTransition } from "./proposal";
const allowed: readonly string[] = [
  "submitted>shortlisted",
  "submitted>declined",
  "submitted>withdrawn",
  "submitted>hired",
  "submitted>closed",
  "shortlisted>declined",
  "shortlisted>withdrawn",
  "shortlisted>hired",
  "shortlisted>closed",
];
describe("proposal: PRD 03 §3", () => {
  for (const from of proposal_status)
    for (const to of proposal_status)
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
