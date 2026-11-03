import { test, expect } from "./fixtures/test";

test("beta welcome dismisses once and stays dismissed after reload", async ({
  page,
}) => {
  test.skip(process.env.E2E_DEMO_MODE !== "1", "Beta mode only");
  await page.goto("/");
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Currently In Beta Mode" }),
  ).toBeVisible();
  const box = await page.getByRole("dialog").boundingBox();
  const viewport = page.viewportSize()!;
  expect(Math.abs(box!.x + box!.width / 2 - viewport.width / 2)).toBeLessThan(
    2,
  );
  expect(Math.abs(box!.y + box!.height / 2 - viewport.height / 2)).toBeLessThan(
    2,
  );
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).not.toBeVisible();
  await page.reload();
  await expect(page.locator(".public-header")).toBeVisible();
  await expect(page.getByRole("dialog")).not.toBeVisible();
  await expect(page.locator(".gw-demo-notice")).toHaveCount(0);
});

test("public header navigates without a document reload and footer controls work", async ({
  page,
}) => {
  await page.addInitScript(() =>
    localStorage.setItem("gigwura-beta-welcome-v1", "dismissed"),
  );
  await page.goto("/");
  await expect(page.locator("h1")).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, 450));
  await expect(page.locator(".public-header")).toHaveAttribute(
    "data-scrolled",
    "true",
  );
  await page.getByRole("button", { name: "Pause Motion" }).click();
  await expect(page.locator(".motion-footer")).toHaveAttribute(
    "data-paused",
    "true",
  );
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.getByRole("button", { name: "Back To Top" }).click();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  if ((page.viewportSize()?.width ?? 0) < 768) {
    await page.getByRole("button", { name: "Open Menu" }).click();
    await expect(page.locator("#public-navigation")).toBeVisible();
  }
  await page.evaluate(
    () => (document.documentElement.dataset.navigationMarker = "retained"),
  );
  await page.locator('#public-navigation a[href="/search"]').click();
  await expect(page).toHaveURL(/\/search$/);
  await expect(page.locator("html")).toHaveAttribute(
    "data-navigation-marker",
    "retained",
  );
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});
