import { expect, it } from "vitest";
import corpus from "./__fixtures__/contact-corpus.json";
import { maskContactInfo } from "./contactInfo";
it.each(corpus.contact)("masks contact span: %s", (text) => {
  const result = maskContactInfo(text, { hasContract: false });
  expect(result.masked).toBe(true);
  expect(result.text).toContain("•••");
  expect(result.matches.length).toBeGreaterThan(0);
});
it("preserves at least 98% of 200 normal messages", () => {
  expect(corpus.normal).toHaveLength(200);
  const mistakes = corpus.normal.filter(
    (text) => maskContactInfo(text, { hasContract: false }).masked,
  );
  expect(mistakes.length).toBeLessThan(4);
});
it("never masks contracted conversations", () => {
  for (const text of corpus.contact)
    expect(maskContactInfo(text, { hasContract: true })).toEqual({
      text,
      masked: false,
      matches: [],
    });
});
it("merges overlapping spans without dropping adjacent text", () => {
  expect(
    maskContactInfo("Use https://wa.me/233241234567 please", {
      hasContract: false,
    }).text,
  ).toBe("Use ••• please");
  expect(
    maskContactInfo("Email a@example.com or call 0241234567.", {
      hasContract: false,
    }).text,
  ).toBe("Email ••• or call •••.");
});
