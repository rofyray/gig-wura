import { describe, it, expect } from "vitest";
import { parseCopyDeck, flatten } from "./copy-sync";
describe("copy tables", () => {
  it("preserves ICU, escaped pipes and quoted copy", () =>
    expect(
      flatten(
        parseCopyDeck(
          "| key | copy | notes |\n| common.count | {count, plural, one {# item} other {# items}} | |\n| common.pipe | A \\| B | |",
        ),
      ),
    ).toEqual({
      "common.count": "{count, plural, one {# item} other {# items}}",
      "common.pipe": "A | B",
    }));
  it("rejects duplicate keys", () =>
    expect(() => parseCopyDeck("| a.b | One |\n| a.b | Two |")).toThrow(
      "Duplicate",
    ));
  it("rejects empty input and prefix collisions", () => {
    expect(() => parseCopyDeck("")).toThrow();
    expect(() => parseCopyDeck("| a.b | One |\n| a.b.c | Two |")).toThrow();
  });
});
