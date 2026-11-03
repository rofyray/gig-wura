import { test, expect } from "./fixtures/test";

test(
  "foundation renders without horizontal overflow",
  { tag: "@slow-network" },
  async ({ page }) => {
    const response = await page.goto("/");
    expect(response?.status()).toBe(200);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Find the Right People for Your Business.",
    );
    const dimensions = await page.evaluate(() => ({
      viewport: document.documentElement.clientWidth,
      content: document.documentElement.scrollWidth,
    }));
    expect(dimensions.content).toBeLessThanOrEqual(dimensions.viewport);
  },
);

test("HTML carries the security policy", async ({ request }) => {
  const response = await request.get("/");
  expect(response.ok()).toBe(true);
  const csp = response.headers()["content-security-policy"];
  expect(csp).toBeDefined();
  expect(csp).toMatch(/(?:^|;)\s*object-src 'none'(?:;|$)/);
  expect(csp).toMatch(/(?:^|;)\s*frame-ancestors 'none'(?:;|$)/);
  expect(csp).toMatch(/(?:^|;)\s*base-uri 'self'(?:;|$)/);
});

test("offline fallback is reachable", async ({ page }) => {
  const response = await page.goto("/offline");
  expect(response?.status()).toBe(200);
  await expect(
    page.getByText("You're offline. Check your data or Wi-Fi.", {
      exact: true,
    }),
  ).toBeVisible();
});
