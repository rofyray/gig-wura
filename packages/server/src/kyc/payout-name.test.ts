import { expect, test } from "vitest";
import { matchesVerifiedPayoutName } from "./results";
test("payout matching permits normalized order and middle-name differences while preserving surname", () => {
  expect(
    matchesVerifiedPayoutName("Adjoa Ama Mensah", "MENSAH ADJOA AMA"),
  ).toBe(true);
  expect(matchesVerifiedPayoutName("Adjoa Ama Mensah", "Adjoa Mensah")).toBe(
    true,
  );
  expect(matchesVerifiedPayoutName("Adjoa Ama Mensah", "Adjoa Ama Owusu")).toBe(
    false,
  );
  expect(matchesVerifiedPayoutName("Adjoa Mensah", "Mensah")).toBe(false);
  expect(matchesVerifiedPayoutName("", "Adjoa Mensah")).toBe(false);
});
