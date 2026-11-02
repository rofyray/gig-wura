import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import type { Page } from "@playwright/test";
import { test, expect } from "./fixtures/auth";
const require = createRequire(import.meta.url);
const axeSource = readFileSync(
  require.resolve("axe-core", { paths: [resolve("apps/web")] }),
  "utf8",
);
async function audit(page: Page) {
  await page.evaluate(axeSource);
  const result = await page.evaluate(async () =>
    (
      window as unknown as {
        axe: {
          run: (
            node: Document,
            options: unknown,
          ) => Promise<{
            violations: { id: string; nodes: { target: string[] }[] }[];
          }>;
        };
      }
    ).axe.run(document, {
      runOnly: {
        type: "tag",
        values: ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"],
      },
    }),
  );
  expect(result.violations).toEqual([]);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
}
test("service editor saves, recovers without local storage, uploads and submits three packages", async ({
  page,
  asUser,
  db,
}) => {
  test.setTimeout(90_000);
  const actor = await asUser("efua");
  let id = "";
  try {
    await page.goto("/services/new");
    await page
      .getByLabel("Service title", { exact: true })
      .fill("Monthly bookkeeping for local shops");
    id = new URL(page.url()).searchParams.get("draft")!;
    await page
      .getByLabel("Search tags", { exact: true })
      .fill("accounts, shops");
    await audit(page);
    await page.getByRole("button", { name: "Pricing", exact: true }).click();
    await page
      .locator("#tier-summary-0")
      .fill("Reconcile one month of accounts");
    await page.locator("#tier-features-0").fill("Monthly accounts");
    await page
      .getByRole("textbox", { name: "Price", exact: true })
      .fill("0.01");
    await page.getByRole("textbox", { name: "Price", exact: true }).blur();
    await page.getByRole("button", { name: "Save draft", exact: true }).click();
    await expect(
      page.getByRole("textbox", { name: "Price", exact: true }),
    ).toHaveAttribute("aria-invalid", "true");
    await page.getByRole("textbox", { name: "Price", exact: true }).fill("100");
    await page.getByRole("textbox", { name: "Price", exact: true }).blur();
    await page
      .getByRole("button", { name: "Offer three packages", exact: true })
      .click();
    for (let i = 0; i < 3; i++) {
      await page
        .locator(`#tier-summary-${i}`)
        .fill(`Reconcile ${i + 1} months of accounts`);
      await page
        .locator(`#tier-features-${i}`)
        .fill("Monthly accounts\nBank reconciliation");
    }
    await audit(page);
    await page
      .getByRole("button", { name: "Description", exact: true })
      .click();
    await page
      .locator("#service-description")
      .fill(
        "I will reconcile your records and prepare clear monthly accounts for your business.",
      );
    await page.getByRole("button", { name: "Save draft", exact: true }).click();
    await expect
      .poll(
        async () =>
          (await db.from("services").select("title").eq("id", id).single()).data
            ?.title,
      )
      .toBe("Monthly bookkeeping for local shops");
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await expect(page.getByLabel("Service title", { exact: true })).toHaveValue(
      "Monthly bookkeeping for local shops",
    );
    await page.getByRole("button", { name: "Gallery", exact: true }).click();
    await page.locator('input[type="file"]').setInputFiles({
      name: "sample.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from("%PDF-1.7\n%%EOF"),
    });
    await expect(page.getByRole("link", { name: "PDF 1" })).toBeVisible();
    await page.getByRole("button", { name: "Publish", exact: true }).click();
    await audit(page);
    await page
      .getByRole("button", { name: "Submit for review", exact: true })
      .click();
    await expect(page).toHaveURL(/\/services$/);
    await expect(
      page.getByText("Being reviewed", { exact: true }),
    ).toBeVisible();
    await audit(page);
  } finally {
    if (id) {
      const { data } = await db
        .from("services")
        .select("gallery")
        .eq("id", id)
        .maybeSingle();
      const media = data?.gallery as
        { path: string; thumbPath?: string }[] | undefined;
      if (media?.length)
        await db.storage
          .from("service-media")
          .remove(
            media.flatMap((item) => [
              item.path,
              ...(item.thumbPath ? [item.thumbPath] : []),
            ]),
          );
      const deleted = await db
        .from("services")
        .delete()
        .eq("id", id)
        .eq("freelancer_id", actor.id);
      expect(deleted.error).toBeNull();
    }
  }
});
test("public service tabs, Save Data gallery and metadata are accessible without loading Paystack", async ({
  page,
  context,
  asUser,
  db,
}) => {
  test.setTimeout(60_000);
  const actor = await asUser("efua"),
    id = randomUUID(),
    slug = `bookkeeping-${id.slice(0, 8)}`,
    path = `${id}/${actor.id}/${randomUUID()}.pdf`;
  try {
    expect(
      (
        await db.storage
          .from("service-media")
          .upload(path, Buffer.from("%PDF-fixture"), {
            contentType: "application/pdf",
          })
      ).error,
    ).toBeNull();
    expect(
      (
        await db.from("services").insert({
          id,
          freelancer_id: actor.id,
          status: "published",
          slug,
          title: "Monthly bookkeeping for local shops",
          description:
            "Clear accounts and bank reconciliations for your small business.",
          category_id: "accounting-finance",
          subcategory_id: "bookkeeping",
          gallery: [{ path, kind: "pdf" }],
          tiers: ["basic", "standard", "premium"].map((key, i) => ({
            key,
            name: ["Basic", "Standard", "Premium"][i],
            summary: `${i + 1} months of clear accounts`,
            price_pesewas: (i + 1) * 10000,
            delivery_days: 7,
            revisions: 1,
            features: ["Monthly accounts"],
          })),
          billing: "one_off",
          min_price_pesewas: 10000,
        })
      ).error,
    ).toBeNull();
    await context.clearCookies();
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "connection", {
        value: {
          saveData: true,
          addEventListener() {},
          removeEventListener() {},
        },
      });
    });
    const paymentRequests: string[] = [];
    page.on("request", (request) => {
      if (/paystack\.co|paystack\.com/.test(request.url()))
        paymentRequests.push(request.url());
    });
    if (process.env.SERVICE_PERF === "1") {
      const cdp = await context.newCDPSession(page);
      await cdp.send("Network.enable");
      await cdp.send("Network.emulateNetworkConditions", {
        offline: false,
        latency: 150,
        downloadThroughput: (1.6 * 1024 * 1024) / 8,
        uploadThroughput: (750 * 1024) / 8,
      });
      await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
      await page.addInitScript(() => {
        new PerformanceObserver((list) => {
          (window as unknown as { serviceLcp: number }).serviceLcp = list
            .getEntries()
            .at(-1)!.startTime;
        }).observe({ type: "largest-contentful-paint", buffered: true });
      });
    }
    await page.goto(`/s/${slug}`);
    if (process.env.SERVICE_PERF === "1") {
      await page.evaluate(() => document.fonts.ready);
      await expect
        .poll(() =>
          page.evaluate(
            () =>
              (window as unknown as { serviceLcp?: number }).serviceLcp ?? 0,
          ),
        )
        .toBeGreaterThan(0);
      const lcp = await page.evaluate(
        () => (window as unknown as { serviceLcp: number }).serviceLcp,
      );
      console.info(
        `Service production LCP: ${Math.round(lcp)} ms at ${page.viewportSize()!.width}px`,
      );
      expect(lcp).toBeLessThanOrEqual(2500);
    }
    await expect(page).toHaveTitle(/Monthly bookkeeping for local shops/);
    await expect(
      page.getByRole("tab", { name: "Basic", exact: true }),
    ).toHaveAttribute("aria-selected", "true");
    await page.getByRole("tab", { name: "Basic", exact: true }).focus();
    await page.keyboard.press("ArrowRight");
    await expect(
      page.getByRole("tab", { name: "Standard", exact: true }),
    ).toHaveAttribute("aria-selected", "true");
    await expect(
      page.getByRole("button", { name: "View gallery", exact: true }),
    ).toBeVisible();
    await page
      .getByRole("button", { name: "View gallery", exact: true })
      .click();
    await expect(page.getByRole("link", { name: "PDF 1" })).toBeVisible();
    await audit(page);
    if (process.env.SERVICE_VISUAL === "1")
      await page.screenshot({
        path: `/private/tmp/gigwura-service-${page.viewportSize()!.width}.png`,
        fullPage: true,
      });
    expect(paymentRequests).toEqual([]);
    await page.getByRole("button", { name: /Pay GH₵/ }).click();
    await expect(page).toHaveURL(/\/sign-in\?next=/);
    expect(
      decodeURIComponent(new URL(page.url()).searchParams.get("next")!),
    ).toBe(`/s/${slug}?tier=standard`);
  } finally {
    await db.storage.from("service-media").remove([path]);
    expect(
      (
        await db
          .from("services")
          .delete()
          .eq("id", id)
          .eq("freelancer_id", actor.id)
      ).error,
    ).toBeNull();
  }
});
