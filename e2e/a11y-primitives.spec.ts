import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
const require = createRequire(import.meta.url);
const axeSource = readFileSync(
  require.resolve("axe-core", { paths: [resolve("apps/web")] }),
  "utf8",
);
const devUi = process.env.E2E_DEV_UI === "1";
test("development component gallery is unavailable in production", async ({
  page,
}) => {
  test.skip(
    devUi,
    "Production boundary is tested against the production server.",
  );
  const response = await page.goto("/dev/ui");
  expect(response?.status()).toBe(404);
});
test.describe("component gallery", () => {
  test.skip(!devUi, "Run against a dev server with E2E_DEV_UI=1.");
  test("primitives, open sheet and dialog pass axe", async ({ page }) => {
    await page.goto("/dev/ui");
    await page.getByRole("heading", { name: "GigWura · T04 / T24" }).waitFor();
    const audit = async () => {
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
    };
    await audit();
    await page
      .getByRole("button", { name: "Pay into SecurePay", exact: true })
      .click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.locator(".gw-modal").evaluate(async (element) => {
      await Promise.all(
        element.getAnimations().map((animation) => animation.finished),
      );
    });
    await audit();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toBeHidden();
    await page
      .getByRole("button", { name: "Delete", exact: true })
      .last()
      .click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.locator(".gw-modal").evaluate(async (element) => {
      await Promise.all(
        element.getAnimations().map((animation) => animation.finished),
      );
    });
    await audit();
    await page.getByRole("button", { name: "Cancel", exact: true }).click();
    await expect(page.getByRole("dialog")).toBeHidden();
  });
  test("money input emits integer pesewas and supports clearing", async ({
    page,
  }) => {
    await page.goto("/dev/ui");
    const input = page.getByRole("textbox", { name: "Price", exact: true });
    await input.fill("12.34");
    await input.blur();
    await expect(page.getByTestId("money-pesewas")).toHaveText("1234");
    await input.fill("0.01");
    await input.blur();
    await expect(page.getByTestId("money-pesewas")).toHaveText("1");
    await input.fill("");
    await input.blur();
    await expect(page.getByTestId("money-pesewas")).toHaveText("—");
  });
  test("chips fill composer, keyboard tabs switch panels, targets meet 44px", async ({
    page,
  }) => {
    await page.goto("/dev/ui");
    await page
      .getByRole("button", { name: "Monthly books", exact: true })
      .click();
    await expect(
      page.getByRole("textbox", { name: "Message", exact: true }),
    ).toHaveValue("Monthly books");
    await page.getByRole("button", { name: "Send", exact: true }).click();
    await expect(page.locator(".gw-bubble[data-self]").last()).toHaveText(
      "Monthly books",
    );
    await page.getByRole("tab", { name: "Files", exact: true }).focus();
    await page.keyboard.press("ArrowRight");
    await expect(
      page.getByRole("tab", { name: "Activity", exact: true }),
    ).toHaveAttribute("aria-selected", "true");
    const small = await page
      .locator(
        "main button, main .gw-radio, main .gw-checkbox, main .gw-switch, main .gw-tab",
      )
      .evaluateAll((elements) =>
        elements
          .filter((el) => {
            const box = el.getBoundingClientRect();
            return (
              box.width > 0 &&
              box.height > 0 &&
              (box.width < 44 || box.height < 44)
            );
          })
          .map((el) => el.textContent),
      );
    expect(small).toEqual([]);
  });
});
