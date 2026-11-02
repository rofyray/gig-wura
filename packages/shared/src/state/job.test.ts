import { describe, it, expect } from "vitest";
import { job_status } from "../enums";
import { canTransition, assertTransition } from "./job";
const allowed: readonly string[] = [
  "draft>pending_review",
  "pending_review>open",
  "pending_review>rejected",
  "open>closed",
  "open>filled",
  "open>cancelled",
];
describe("job: PRD 03 §3", () => {
  for (const from of job_status)
    for (const to of job_status)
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
