import { describe, it, expect } from "vitest";
import { application_status } from "../enums";
import { canTransition, assertTransition } from "./application";
const allowed: readonly string[] = [
  "draft>submitted",
  "submitted>approved",
  "submitted>changes_requested",
  "submitted>rejected",
  "changes_requested>submitted",
];
describe("application: PRD 03 §3", () => {
  for (const from of application_status)
    for (const to of application_status)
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
