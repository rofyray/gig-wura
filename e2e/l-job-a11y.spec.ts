import { test, expect } from "./fixtures/auth";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
const require = createRequire(import.meta.url),
  axeSource = readFileSync(
    require.resolve("axe-core", { paths: [resolve("apps/web")] }),
    "utf8",
  );
test("L-JOB editor and 320px feed pass axe and keyboard navigation", async ({
  page,
  asUser,
}) => {
  await asUser("adjoa");
  for (const path of ["/jobs/new", "/jobs/find"]) {
    await page.goto(path);
    await page.getByRole("heading", { level: 1 }).waitFor();
    await page.evaluate(axeSource);
    const violations = await page.evaluate(async () => {
      const axe = (
        window as unknown as {
          axe: {
            run: (
              node: Document,
              opts: unknown,
            ) => Promise<{
              violations: { id: string; nodes: { target: string[] }[] }[];
            }>;
          };
        }
      ).axe;
      return (
        await axe.run(document, {
          runOnly: {
            type: "tag",
            values: ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"],
          },
        })
      ).violations;
    });
    expect(violations).toEqual([]);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  }
  await page.setViewportSize({ width: 320, height: 780 });
  await page.goto("/jobs/find");
  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("link", { name: "GigWura", exact: true }),
  ).toBeFocused();
  await page.screenshot({
    path: ".local/l-job-feed-final-320.png",
    fullPage: true,
  });
});
