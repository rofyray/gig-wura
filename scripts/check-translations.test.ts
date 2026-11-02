import { it, expect } from "vitest";
import { checkTranslations } from "./check-translations";
const keys = { "landing.hero.title": "Title", "common.action.save": "Save" };
it("accepts full keys and namespaced aliases", () => {
  expect(
    checkTranslations(
      "const t=await getT();t('landing.hero.title'); const copy=useT('common.action');copy('save');",
      "test.ts",
      keys,
    ),
  ).toEqual([]);
});
it("rejects missing ordinary, rich, markup and raw keys", () => {
  for (const method of ["", ".rich", ".markup", ".raw"])
    expect(
      checkTranslations(
        `const t=useT('landing.hero');t${method}('missing');`,
        "test.ts",
        keys,
      ),
    ).toEqual(["test.ts: unknown copy key landing.hero.missing"]);
});
it("respects independent component scopes", () => {
  expect(
    checkTranslations(
      "function A(){const t=useT('landing.hero');t('title');} function B(){const t=useT('common.action');t('save');}",
      "test.ts",
      keys,
    ),
  ).toEqual([]);
});
it("does not mistake unrelated t calls for translations", () =>
  expect(
    checkTranslations("const t=()=>{};t('anything');", "test.ts", keys),
  ).toEqual([]));

it("supports locale-only server options and raw message objects", () => {
  expect(
    checkTranslations(
      "const t=await getT({locale:'en-GH'});t('landing.hero.title');",
      "test.ts",
      keys,
    ),
  ).toEqual([]);
  expect(
    checkTranslations(
      "const t=useT('landing');t.raw('hero');",
      "test.ts",
      keys,
    ),
  ).toEqual([]);
  expect(
    checkTranslations(
      "const t=useT('landing');t.raw('missing');",
      "test.ts",
      keys,
    ),
  ).toHaveLength(1);
});
