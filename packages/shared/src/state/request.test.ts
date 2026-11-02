import { describe, it, expect } from "vitest";
import { request_status } from "../enums";
import { canTransition, assertTransition } from "./request";
const allowed: readonly string[] = [
  "open>accepted",
  "open>declined",
  "open>withdrawn",
  "open>escalated",
  "declined>escalated",
  "accepted>resolved",
  "escalated>resolved",
];
describe("request: PRD 03 §3", () => {
  for (const from of request_status)
    for (const to of request_status)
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
