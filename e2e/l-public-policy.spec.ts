import { test, expect } from "@playwright/test";

for (const [path, title] of [
  ["/legal/terms", "Terms of service"],
  ["/legal/privacy", "Privacy policy"],
  ["/legal/refunds", "Refund and cancellation policy"],
  ["/legal/guidelines", "Community guidelines"],
  ["/how-securepay-works", "How SecurePay works"],
] as const) {
  test(`${path} explains the pilot and links its policies`, async ({
    page,
  }) => {
    await page.goto(path);
    await expect(
      page.getByRole("heading", { level: 1, name: title, exact: true }),
    ).toBeVisible();
    await expect(page.getByText(/No real money moves here/)).toBeVisible();
    await expect(page.getByText("Last updated 2 November 2026")).toBeVisible();
    await expect(
      page
        .getByRole("navigation", { name: "Policies and trust" })
        .getByRole("link", { name: "Refund and cancellation policy" }),
    ).toHaveAttribute("href", "/legal/refunds");
    await expect(page.getByRole("contentinfo")).toBeVisible();
    await expect(page.locator("main")).not.toContainText(/escrow|lorem ipsum/i);
  });
}
