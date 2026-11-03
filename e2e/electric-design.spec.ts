import { test, expect } from "./fixtures/auth";

test("homepage links and search focus remain distinct without underlines or thick outlines", async ({
  page,
}) => {
  await page.addInitScript(() =>
    localStorage.setItem("gigwura-beta-welcome-v1", "dismissed"),
  );
  await page.goto("/");
  await expect(page.locator(".dis-woven-strip")).toBeVisible();
  const link = page.locator(".public-header nav a").first();
  const style = await link.evaluate((element) => ({
    decoration: getComputedStyle(element).textDecorationLine,
    weight: Number(getComputedStyle(element).fontWeight),
  }));
  expect(style.decoration).toBe("none");
  expect(style.weight).toBeGreaterThanOrEqual(600);
  const input = page.locator('.dis-search input[type="search"]').first();
  await input.focus();
  expect(
    await input.evaluate((element) => getComputedStyle(element).outlineStyle),
  ).toBe("none");
  await page.goto("/search");
  await expect(page.locator(".dis-woven-strip")).toHaveCount(0);
});

test("mobile dashboard actions scroll clear of navigation and admin routes remain reachable", async ({
  page,
  asUser,
}) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await asUser("adjoa");
  await page.goto("/dashboard");
  const action = page.locator(".dashboard-shortcuts a").last();
  await action.scrollIntoViewIfNeeded();
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  const actionBox = await action.boundingBox();
  const navBox = await page.locator(".gw-navigation").boundingBox();
  expect(actionBox).not.toBeNull();
  expect(navBox).not.toBeNull();
  expect(actionBox!.y + actionBox!.height).toBeLessThanOrEqual(navBox!.y);
  await asUser("super");
  await page.goto("/admin");
  const menu = page.locator(".admin-navigation-mobile");
  await expect(menu).not.toHaveAttribute("open");
  await menu.locator("summary").click();
  await menu.getByRole("link", { name: "Users", exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/users$/);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});
