import { test, expect } from "./fixtures/auth";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
const require = createRequire(import.meta.url);
const axeSource = readFileSync(
  require.resolve("axe-core", { paths: [resolve("apps/web")] }),
  "utf8",
);
test("profile setup remains readable at mobile and desktop widths", async ({
  page,
  asUser,
}) => {
  await asUser("akosua");
  for (const [label, width] of [
    ["360", 360],
    ["desktop", 1280],
  ] as const) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/onboarding/freelancer");
    await expect(
      page.getByRole("heading", { name: "The basics", exact: true }),
    ).toBeVisible();
    await expect(page.getByLabel("Your name", { exact: true })).toBeEnabled();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.screenshot({
      path: test.info().outputPath(`l-onb-freelancer-${label}.png`),
      fullPage: true,
    });
    await page.evaluate(axeSource);
    const violations = await page.evaluate(async () => {
      const axe = (
        window as unknown as {
          axe: {
            run: (
              node: Document,
              options: unknown,
            ) => Promise<{ violations: unknown[] }>;
          };
        }
      ).axe;
      return (
        await axe.run(document, {
          runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21aa"] },
        })
      ).violations;
    });
    expect(violations).toEqual([]);
  }
});
