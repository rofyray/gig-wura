import { test, expect } from "./fixtures/auth";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { randomUUID } from "node:crypto";
const require = createRequire(import.meta.url);
const axeSource = readFileSync(
  require.resolve("axe-core", { paths: [resolve("apps/web")] }),
  "utf8",
);
test("accounts without a marketplace role reach setup or the admin console", async ({
  page,
  asUser,
  db,
}) => {
  const client = await asUser("adjoa");
  const result = await db
    .from("users")
    .update({ is_client: false, is_freelancer: false })
    .eq("id", client.id);
  expect(result.error).toBeNull();
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/onboarding(?:\/start)?$/);
  await asUser("ops");
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/admin$/);
});
test("client dashboard shows the exact incoming offer and rejects a freelancer CSV", async ({
  page,
  asUser,
  db,
}) => {
  const freelancer = await asUser("efua");
  const client = await asUser("adjoa");
  const offerId = randomUUID();
  const { error } = await db.from("offers").insert({
    id: offerId,
    client_id: client.id,
    freelancer_id: freelancer.id,
    created_by: "freelancer",
    source: "custom_offer",
    terms: {},
    expires_at: new Date(Date.now() + 86400000).toISOString(),
  });
  if (error) throw error;
  try {
    await page.goto("/dashboard");
    const needs = page.getByRole("region", { name: "Needs you" });
    await expect(
      needs.getByRole("link", { name: "Review offer" }),
    ).toHaveAttribute("href", `/messages/offers/${offerId}`);
    await expect(
      page.getByRole("heading", { name: "My jobs", exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Post a job", exact: true }),
    ).toHaveAttribute("href", "/jobs/new");
    const response = await page.request.get(
      "/dashboard/earnings.csv?from=2026-01-01&to=2026-12-31",
    );
    expect(response.status()).toBe(403);
  } finally {
    const { error: cleanupError } = await db
      .from("offers")
      .delete()
      .eq("id", offerId);
    expect(cleanupError).toBeNull();
  }
});
test("freelancer dashboard supports selected-period CSV, invalid-date recovery, keyboard and accessible responsive layout", async ({
  page,
  asUser,
}) => {
  await asUser("akosua");
  for (const width of [360, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/dashboard");
    await expect(
      page.getByRole("heading", { name: "Needs you", exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Earnings", exact: true }),
    ).toBeVisible();
    await expect(page.locator(".dashboard-period")).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.evaluate(axeSource);
    const violations = await page.evaluate(async () => {
      const axe = (
        window as unknown as {
          axe: {
            run: (
              node: Document,
              options: unknown,
            ) => Promise<{ violations: { id: string }[] }>;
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
  }
  const from = page.locator('input[name="from"]');
  const to = page.locator('input[name="to"]');
  await from.fill("2000-01-01");
  await to.fill("2000-01-31");
  await to.focus();
  // Native desktop date inputs expose separate keyboard segments.
  for (let step = 0; step < 6; step++) {
    await page.keyboard.press("Tab");
    if (
      await page
        .locator(".dashboard-period button")
        .evaluate((node) => node === document.activeElement)
    )
      break;
  }
  await expect(page.locator(".dashboard-period button")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/from=2000-01-01&to=2000-01-31/);
  const download = page.locator(".dashboard-download");
  await expect(download).toHaveAttribute(
    "href",
    "/dashboard/earnings.csv?from=2000-01-01&to=2000-01-31",
  );
  const response = await page.request.get(
    (await download.getAttribute("href"))!,
  );
  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toContain("text/csv");
  expect(response.headers()["cache-control"]).toContain("no-store");
  const body = await response.body();
  expect([...body.subarray(0, 3)]).toEqual([239, 187, 191]);
  expect(body.toString("utf8")).toContain("Currency");
  await page.goto("/dashboard?from=invalid&to=2000-01-01");
  await expect(
    page.getByRole("alert").filter({ hasText: "Choose valid dates" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Needs you", exact: true }),
  ).toBeVisible();
  expect(
    (
      await page.request.get(
        "/dashboard/earnings.csv?from=invalid&to=2000-01-01",
      )
    ).status(),
  ).toBe(400);
});
