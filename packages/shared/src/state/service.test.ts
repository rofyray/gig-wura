import { describe, it, expect } from "vitest";
import { service_status } from "../enums";
import { canTransition, assertTransition } from "./service";
const allowed: readonly string[] = [
  "draft>pending_review",
  "pending_review>published",
  "pending_review>changes_requested",
  "changes_requested>pending_review",
  "published>paused",
  "published>archived",
  "published>pending_review",
  "paused>published",
  "paused>archived",
];
describe("service: PRD 03 §3", () => {
  for (const from of service_status)
    for (const to of service_status)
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
