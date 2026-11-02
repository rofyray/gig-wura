import { test, expect } from "./fixtures/auth";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
const require = createRequire(import.meta.url);
const axeSource = readFileSync(
  require.resolve("axe-core", { paths: [resolve("apps/web")] }),
  "utf8",
);
test("landing, category, search URL filters, ranking and mobile accessibility", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Your skills. Your work. Your rules.",
  );
  await page.screenshot({
    path: "/private/tmp/l-dis-landing.png",
    fullPage: true,
  });
  await page
    .getByRole("link", {
      name: "Accounting and finance Monthly bookkeeping, VAT and E-VAT setup, GRA filing, payroll with SSNIT and PAYE.",
    })
    .click();
  await expect(page).toHaveURL(/browse\/accounting-finance$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Accounting and finance",
  );
  await page.goto("/search?q=bookeeping");
  if (
    !(await page
      .locator(".dis-filters")
      .evaluate((e) => (e as HTMLDetailsElement).open))
  )
    await page.getByText("Filters", { exact: true }).click();
  await page
    .getByLabel("Based in", { exact: true })
    .selectOption("greater-accra");
  await page
    .locator(".dis-filter-form")
    .getByRole("button", { name: "Show results" })
    .click();
  await expect(page).toHaveURL(/region=greater-accra/);
  await page.goBack();
  await expect(page).toHaveURL("/search?q=bookeeping");
  await page.goto("/how-ranking-works");
  await expect(page.getByText("40%", { exact: true })).toBeVisible();
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto("/");
  await page.evaluate(axeSource);
  const violations = await page.evaluate(async () => {
    const api = (
      window as unknown as {
        axe: {
          run: (
            n: Document,
            o: unknown,
          ) => Promise<{ violations: { id: string }[] }>;
        };
      }
    ).axe;
    return (
      await api.run(document, {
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
  await page.screenshot({
    path: "/private/tmp/l-dis-mobile.png",
    fullPage: true,
  });
});
test("first discovery response is usable without JavaScript", async ({
  browser,
}) => {
  const context = await browser.newContext({
    javaScriptEnabled: false,
    viewport: { width: 360, height: 800 },
  });
  try {
    const page = await context.newPage();
    await page.goto("/search?q=bookkeeping");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Find talent",
    );
    await expect(page.locator("form[role=search] input")).toHaveValue(
      "bookkeeping",
    );
    await expect(
      page.getByRole("link", { name: "Freelancers", exact: true }).last(),
    ).toBeVisible();
  } finally {
    await context.close();
  }
});
test("signed-in concierge persists a request, shows its reference, and protects shortlist ownership", async ({
  page,
  asUser,
  db,
}) => {
  const ops = await asUser("ops");
  await db.auth.admin.updateUserById(ops.id, {
    email: "dis-ops@example.test",
    email_confirm: true,
  });
  await db
    .from("users")
    .update({ email: "dis-ops@example.test" })
    .eq("id", ops.id);
  const client = await asUser("adjoa");
  let id = "";
  try {
    await page.goto("/concierge");
    await page
      .getByLabel("What do you need help with?", { exact: true })
      .fill("I need monthly bookkeeping for my local retail business.");
    await page
      .getByLabel("Your name", { exact: true })
      .fill("Discovery client");
    await page.getByLabel("Email", { exact: true }).fill(client.email);
    await page.getByLabel("How should we reach you?").selectOption("email");
    const slow = await page.context().newCDPSession(page);
    await slow.send("Network.enable");
    await slow.send("Network.emulateNetworkConditions", {
      offline: false,
      latency: 1000,
      downloadThroughput: 32000,
      uploadThroughput: 8000,
    });
    await page
      .getByRole("button", { name: "Send to the GigWura team" })
      .click();
    await expect(
      page.getByRole("heading", { name: "Got it, thank you" }),
    ).toBeVisible();
    await expect(page.locator("strong").last()).toHaveText(/^GW-[A-F0-9]{12}$/);
    await slow.detach();
    const rows = await db
      .from("concierge_requests")
      .select("id,client_id,status")
      .eq("client_id", client.id);
    expect(rows.error).toBeNull();
    expect(rows.data).toHaveLength(1);
    id = rows.data![0]!.id;
    expect(rows.data![0]!.status).toBe("new");
    await page.getByRole("link", { name: "Your shortlist is ready" }).click();
    await expect(page).toHaveURL(`/concierge/${id}`);
    await expect(
      page.getByText("Our team is working on your shortlist."),
    ).toBeVisible();
    await asUser("kojo");
    await page.goto(`/concierge/${id}`);
    await expect(
      page.getByRole("button", { name: "Claim my request" }),
    ).toBeVisible();
    await expect(
      page.getByText(
        "I need monthly bookkeeping for my local retail business.",
      ),
    ).toHaveCount(0);
  } finally {
    if (id) await db.from("concierge_requests").delete().eq("id", id);
    await db.from("notification_outbox").delete().eq("user_id", ops.id);
    await db.from("notifications").delete().eq("user_id", ops.id);
  }
});
