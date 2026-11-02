import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
const require = createRequire(import.meta.url);
const axeSource = readFileSync(
  require.resolve("axe-core", { paths: [resolve("apps/web")] }),
  "utf8",
);
const screens = ["landing", "browse", "workroom", "pay", "wallet"];
test.describe("approved E direction development screens", () => {
  test.skip(
    process.env.E2E_DEV_UI !== "1",
    "Only in non-production builds; set E2E_DEV_UI=1.",
  );
  for (const width of [360, 1280])
    for (const screen of screens)
      test(`${screen} at ${width}px`, async ({ page }, testInfo) => {
        await page.setViewportSize({ width, height: 844 });
        const errors: string[] = [];
        page.on("pageerror", (error) => errors.push(error.message));
        await page.goto(`/dev/ui/screens/${screen}`);
        await page.locator("main h1, .gw-topbar h1").first().waitFor();
        await page.evaluate(() => document.fonts.ready);
        await page.emulateMedia({ reducedMotion: "reduce" });
        await expect(page.locator("body")).not.toContainText("MISSING_MESSAGE");
        expect(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= window.innerWidth,
          ),
        ).toBe(true);
        await page.evaluate(axeSource);
        const violations = await page.evaluate(async () => {
          const axe = (
            window as unknown as {
              axe: {
                run: (
                  node: Document,
                  opts: unknown,
                ) => Promise<{ violations: unknown[] }>;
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
        expect(errors).toEqual([]);
        await page.addStyleTag({
          content: "nextjs-portal { display:none !important; }",
        });
        const path = testInfo.outputPath(`${screen}-${width}.png`);
        await page.screenshot({ path, fullPage: true });
        await testInfo.attach(`${screen}-${width}`, {
          path,
          contentType: "image/png",
        });
      });
  test("browse filters, chat and money sheet demos respond without network mutations", async ({
    page,
  }) => {
    await page.goto("/dev/ui/screens/browse");
    await expect(page.locator(".gw-service-card")).toHaveCount(3);
    await page.getByRole("button", { name: "Monthly", exact: true }).click();
    await expect(page.locator(".gw-service-card")).toHaveCount(2);
    await page
      .getByRole("textbox", { name: "What do you need help with?" })
      .fill("Efua");
    await expect(page.locator(".gw-service-card")).toHaveCount(1);
    await page.goto("/dev/ui/screens/workroom");
    await page
      .getByRole("button", { name: "Ask for changes", exact: true })
      .click();
    await page
      .getByRole("textbox", { name: "What needs to change?" })
      .fill("Please check October totals.");
    await page
      .getByRole("button", { name: "Send request", exact: true })
      .click();
    await expect(page.locator(".gw-bubble[data-self]")).toContainText(
      "Please check October totals.",
    );
    await page.goto("/dev/ui/screens/pay");
    await page
      .getByRole("button", { name: "Pay GH₵ 1,529.25", exact: true })
      .click();
    await expect(page.locator("[data-confirming]")).toBeVisible();
  });
});
