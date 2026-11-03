import { randomUUID } from "node:crypto";
import postgres from "postgres";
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
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.evaluate(() => {
    for (const animation of document.getAnimations())
      if (animation.effect?.getTiming().iterations !== Infinity)
        animation.finish();
  });
  await page.evaluate(axeSource);
  const violations = await page.evaluate(async () => {
    const axe = (
      window as unknown as {
        axe: {
          run: (d: Document, o: unknown) => Promise<{ violations: unknown[] }>;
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

test("wallet and receipts require authentication", async ({ page }) => {
  for (const url of ["/wallet", "/wallet/payout-methods", "/receipts"]) {
    await page.goto(url);
    await expect(page).toHaveURL(/\/sign-in/);
  }
});

test("payer-only return rejects URL success, confirms durable state, retries with transparent fees, and protects printable receipts", async ({
  page,
  asUser,
  db,
  context,
  browser,
}) => {
  test.setTimeout(120000);
  const freelancer = await asUser("efua"),
    client = await asUser("kojo"),
    contract = randomUUID(),
    milestone = randomUUID(),
    payment = randomUUID(),
    receipt = randomUUID(),
    reference = `gw-ui-${randomUUID()}`;
  const must = (result: { error: unknown }) => expect(result.error).toBeNull();
  try {
    must(
      await db.from("contracts").insert({
        id: contract,
        client_id: client.id,
        freelancer_id: freelancer.id,
        source: "custom_offer",
        title: "Monthly accounts",
        type: "milestones",
        platform_fee_bps: 1000,
        processing_fee_bps: 195,
        config_version: 1,
        client_entity_type: "company",
      }),
    );
    must(
      await db.from("milestones").insert({
        id: milestone,
        contract_id: contract,
        seq: 1,
        kind: "milestone",
        title: "First milestone",
        amount_pesewas: 150000,
        state: "funding_pending",
      }),
    );
    must(
      await db.from("payments").insert({
        id: payment,
        client_id: client.id,
        freelancer_id: freelancer.id,
        contract_id: contract,
        milestone_id: milestone,
        reference,
        attempt: 1,
        amount_pesewas: 150000,
        processing_fee_pesewas: 2925,
        total_pesewas: 152925,
        status: "pending",
      }),
    );
    must(
      await db
        .from("milestones")
        .update({ payment_id: payment })
        .eq("id", milestone),
    );
    await page.goto(
      `/pay/return?reference=${reference}&success=true&status=success`,
    );
    await expect(
      page.locator('[data-payment-state="confirming"]'),
    ).toBeVisible();
    await expect(
      page.getByText("Payment received", { exact: true }),
    ).toHaveCount(0);
    await audit(page);
    const slowContext = await browser.newContext({
      storageState: await context.storageState(),
      viewport: { width: 360, height: 800 },
    });
    const slowPage = await slowContext.newPage();
    await slowPage.clock.install();
    const firstPoll = slowPage.waitForResponse(
      (response) =>
        new URL(response.url()).pathname ===
        `/api/securepay/status/${reference}`,
    );
    await slowPage.goto(`/pay/return?ref=${reference}`);
    await expect(
      slowPage.locator('[data-payment-state="confirming"]'),
    ).toBeVisible();
    await firstPoll; // SSR content alone does not prove the client timeout has been registered.
    await slowPage.clock.fastForward(180001);
    await expect(
      slowPage.getByText(
        "Still confirming. We'll notify you as soon as it's through.",
      ),
    ).toBeVisible();
    await slowContext.close();
    must(
      await db.from("payments").update({ status: "failed" }).eq("id", payment),
    );
    must(
      await db
        .from("milestones")
        .update({ state: "awaiting_funding" })
        .eq("id", milestone),
    );
    await page.goto(`/pay/return?ref=${reference}`);
    await page.getByRole("button", { name: "Try again", exact: true }).click();
    await expect(page.getByText("GH₵ 1,529.25", { exact: true })).toBeVisible();
    await expect(page.getByText("GH₵ 29.25", { exact: true })).toBeVisible();
    await expect(
      page.getByText(/Payment processing isn't refunded/),
    ).toBeVisible();
    await page.getByRole("button", { name: "How SecurePay works" }).click();
    await expect(
      page.getByText("You pay for this milestone now."),
    ).toBeVisible();
    await page.keyboard.press("Escape");
    await audit(page);

    // Keep the provider iframe local; its browser callback is only a hint.
    await page.route("https://checkout.paystack.com/**", (route) =>
      route.fulfill({
        contentType: "text/html",
        body: "<html><body></body></html>",
      }),
    );
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Pay GH₵ 1,529.25", exact: true })
      .click();
    await expect(
      page.locator('iframe[src^="https://checkout.paystack.com"]').last(),
    ).toBeVisible();

    await page.evaluate(() =>
      window.dispatchEvent(
        new MessageEvent("message", {
          origin: "https://checkout.paystack.com",
          data: { event: "cancel", data: {} },
        }),
      ),
    );
    await expect(
      page.getByRole("dialog").locator('[data-payment-state="cancelled"]'),
    ).toBeVisible();

    const attempt = await db
      .from("payments")
      .select("status,attempt")
      .eq("milestone_id", milestone)
      .order("attempt", { ascending: false })
      .limit(1)
      .single();
    expect(attempt.data).toMatchObject({ status: "abandoned", attempt: 2 });
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Try again", exact: true })
      .click();
    await expect(
      page.locator('iframe[src^="https://checkout.paystack.com"]').last(),
    ).toBeVisible();

    await page.evaluate(() =>
      window.dispatchEvent(
        new MessageEvent("message", {
          origin: "https://checkout.paystack.com",
          data: { event: "success", data: { status: "success" } },
        }),
      ),
    );
    await expect(
      page.getByRole("dialog").locator('[data-payment-state="confirming"]'),
    ).toBeVisible();
    await expect(
      page.getByText("Payment received", { exact: true }),
    ).toHaveCount(0);
    await page.keyboard.press("Escape");

    await page.goto("/wallet");
    // Server database evidence, never the redirect query, establishes the funded state.
    must(
      await db.from("payments").update({ status: "success" }).eq("id", payment),
    );
    must(
      await db
        .from("milestones")
        .update({ state: "funded", payment_id: payment })
        .eq("id", milestone),
    );
    must(
      await db.from("receipts").insert({
        id: receipt,
        number: `GW-2026-${randomUUID()}`,
        kind: "payment",
        user_id: client.id,
        payment_id: payment,
        contract_id: contract,
        counterparty_name: "Efua Owusu",
        client_entity_type: "company",
        total_pesewas: 152925,
        lines: [
          { labelKey: "receipt.line.milestone", amountPesewas: 150000 },
          { labelKey: "receipt.line.processing", amountPesewas: 2925 },
        ],
      }),
    );
    await page.goto(`/pay/return?ref=${reference}`);
    await expect(
      page.getByText("Payment received", { exact: true }),
    ).toBeVisible();
    await page.goto("/wallet");
    await expect(
      page.getByRole("heading", { name: "Payments", exact: true }),
    ).toBeVisible();
    await expect(
      page.getByText("First milestone", { exact: true }).first(),
    ).toBeVisible();
    await page.goto(`/receipts/${receipt}`);
    await expect(
      page.getByText(/If your business withholds tax/),
    ).toBeVisible();
    await audit(page);
    await page.screenshot({
      path: "artifacts/l-pay-ui-receipt.png",
      fullPage: true,
    });
    await page.emulateMedia({ media: "print" });

    for (const format of ["A4", "Letter"] as const) {
      const pdf = await page.pdf({ format });
      expect(
        (pdf.toString("latin1").match(/\/Type \/Page\b/g) ?? []).length,
      ).toBe(1);
    }
    await expect(page.locator(".pay-print-controls")).toBeHidden();
    await expect(page.locator(".pay-receipt")).toBeVisible();
    expect(
      await page
        .locator(".pay-receipt")
        .evaluate((e) => e.getBoundingClientRect().height),
    ).toBeLessThan(850);
    await page.emulateMedia({ media: "screen" });
    must(
      await db
        .from("receipts")
        .update({ client_entity_type: "individual" })
        .eq("id", receipt),
    );
    await page.reload();
    await expect(page.getByText(/If your business withholds tax/)).toHaveCount(
      0,
    );
    await page.goto("/receipts?kind=refund");
    await expect(page.getByText("Your receipts will show here.")).toBeVisible();
    await asUser("adjoa");
    await page.goto(`/receipts/${receipt}`);
    await expect(page.locator(".pay-receipt")).toHaveCount(0);
    expect(
      (await page.request.get(`/api/securepay/status/${reference}`)).status(),
    ).toBe(404);
    await page.goto(`/pay/return?ref=${reference}`);
    await expect(page.locator("[data-payment-state]")).toHaveCount(0);
    await context.clearCookies();
    await page.goto(`/receipts/${receipt}`);
    await expect(page).toHaveURL(/\/sign-in/);
  } finally {
    must(await db.from("receipts").delete().eq("contract_id", contract));
    must(
      await db
        .from("milestones")
        .update({ payment_id: null })
        .eq("id", milestone),
    );
    const paymentRows = await db
      .from("payments")
      .select("id")
      .eq("contract_id", contract);
    for (const p of paymentRows.data ?? [])
      must(await db.from("scheduled_tasks").delete().eq("ref_id", p.id));
    must(await db.from("payments").delete().eq("contract_id", contract));
    must(await db.from("milestones").delete().eq("contract_id", contract));
    const databaseUrl = process.env.DATABASE_URL!;
    expect(["localhost", "127.0.0.1"]).toContain(new URL(databaseUrl).hostname);
    const cleanup = postgres(databaseUrl, { prepare: false });
    try {
      await cleanup.begin(async (tx) => {
        const fixture = await tx.unsafe(
          "select id from users where id=$1 and email=$2",
          [client.id, client.email],
        );
        expect(fixture).toHaveLength(1);
        // Session-local trigger suspension only for deleting this test's append-only activity.
        await tx.unsafe("set local session_replication_role = replica");
        await tx.unsafe("delete from contract_activity where contract_id=$1", [
          contract,
        ]);
      });
    } finally {
      await cleanup.end();
    }
    must(await db.from("contracts").delete().eq("id", contract));
  }
});

test(
  "freelancer wallet matches wallet view, gates withdrawals, paginates and previews a masked payout method",
  { tag: "@slow-network" },
  async ({ page, asUser, db }) => {
    test.setTimeout(90000);
    await page.setViewportSize({ width: 320, height: 800 });
    const user = await asUser("efua"),
      method = randomUUID(),
      ids = Array.from({ length: 26 }, () => randomUUID());
    try {
      const { data: balance, error } = await db
        .from("wallets")
        .select("*")
        .eq("user_id", user.id)
        .single();
      expect(error).toBeNull();
      await page.goto("/wallet");
      await expect(
        page.getByRole("heading", { name: "Wallet", exact: true }),
      ).toBeVisible();
      await expect(
        page.getByText("On hold until your payout account is confirmed."),
      ).toBeVisible();
      await expect(
        page.getByRole("button", { name: /Withdraw/ }),
      ).toBeDisabled();
      expect(balance!.available_pesewas).toBe(0);
      await audit(page);
      await page.goto("/wallet/payout-methods");
      await page
        .getByRole("textbox", { name: "MoMo number" })
        .fill("0551234987");
      await page.getByRole("button", { name: "Check account name" }).click();
      await expect(
        page.getByRole("heading", { name: "Is this you?" }),
      ).toBeVisible();
      await expect(
        page.getByText("Adjoa Mensah", { exact: true }),
      ).toBeVisible();
      await page.getByRole("button", { name: "No, change it" }).click();
      await audit(page);
      const inserted = await db.from("payout_methods").insert({
        id: method,
        user_id: user.id,
        type: "mobile_money",
        bank_code: "MTN",
        account_number_masked: "******4987",
        account_number_hash: randomUUID(),
        account_name: "Efua Owusu",
        recipient_code: `RCP_${randomUUID()}`,
        is_default: true,
        verified_at: new Date().toISOString(),
      });
      expect(inserted.error).toBeNull();
      const history = await db.from("payouts").insert(
        ids.map((id, index) => ({
          id,
          user_id: user.id,
          payout_method_id: method,
          recipient_code: "RCP_ui_fixture",
          trigger: "manual" as const,
          amount_pesewas: 1000,
          reference: `gw-po-${id}`,
          status: index === 0 ? ("processing" as const) : ("failed" as const),
          created_at: new Date(Date.now() - index * 1000).toISOString(),
        })),
      );
      expect(history.error).toBeNull();
      await page.goto("/wallet");
      await expect(
        page.getByText(
          "A payout is already being sent. Wait for it to finish before withdrawing again.",
        ),
      ).toBeVisible();
      await expect(
        page.getByRole("button", { name: /Withdraw/ }),
      ).toBeDisabled();
      await expect(page.locator("article.pay-card")).toHaveCount(25);
      await page.getByRole("link", { name: "Show more" }).click();
      await expect(page.locator("article.pay-card")).toHaveCount(1);
      await page.goto("/wallet/payout-methods");
      await expect(page.getByText("******4987", { exact: true })).toBeVisible();
      await expect(page.getByText("Default", { exact: true })).toBeVisible();
      await expect(page.getByText("0551234987", { exact: true })).toHaveCount(
        0,
      );
      await db
        .from("freelancer_profiles")
        .update({ kyc_status: "none" })
        .eq("user_id", user.id);
      await page.goto("/wallet");
      await expect(
        page.getByText("On hold until your ID check is complete."),
      ).toBeVisible();
    } finally {
      await db.from("payouts").delete().in("id", ids);
      await db.from("payout_methods").delete().eq("id", method);
    }
  },
);

test("saving a payout account requires verified OTP and stores only masked details", async ({
  page,
  asUser,
  db,
}) => {
  test.setTimeout(90000);
  const user = await asUser("yaw");
  try {
    await page.goto("/wallet/payout-methods");
    await page.getByRole("textbox", { name: "MoMo number" }).fill("0551234987");
    await page.getByRole("button", { name: "Check account name" }).click();
    await page.getByRole("button", { name: "Yes, that's me" }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    expect(
      (await db.from("payout_methods").select("id").eq("user_id", user.id))
        .data,
    ).toEqual([]);
    // Generate an Auth challenge for this disposable identity, then exercise the actual OTP verification action.
    const challenge = await db.auth.admin.generateLink({
      type: "magiclink",
      email: user.email,
    });
    expect(challenge.error).toBeNull();
    await page
      .getByRole("dialog")
      .getByRole("textbox")
      .fill(challenge.data.properties!.email_otp);
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Confirm", exact: true })
      .click();
    await expect(
      page.getByText("Payout account added. We sent you a confirmation."),
    ).toBeVisible();
    await expect(
      page.getByText(
        "This account is saved. Payouts will wait while our team checks it.",
      ),
    ).toBeVisible();
    const stored = await db
      .from("payout_methods")
      .select("account_number_masked,held_for_review,account_name,is_default")
      .eq("user_id", user.id)
      .single();
    expect(stored.error).toBeNull();
    expect(stored.data).toMatchObject({
      account_number_masked: "******4987",
      account_name: "Adjoa Mensah",
      is_default: true,
      held_for_review: true,
    });
    await expect(
      page.getByRole("textbox", { name: "MoMo number" }),
    ).toHaveValue("");
    await audit(page);
  } finally {
    await db.from("notification_outbox").delete().eq("user_id", user.id);
    await db.from("notifications").delete().eq("user_id", user.id);
    await db.from("safety_events").delete().eq("user_id", user.id);
    await db.from("payout_methods").delete().eq("user_id", user.id);
    await db.from("step_up_tokens").delete().eq("user_id", user.id);
  }
});

test("manual withdrawal verifies OTP, queues split payouts and shows the bank-account hint", async ({
  page,
  asUser,
  db,
}) => {
  test.setTimeout(90000);
  const user = await asUser("efua"),
    method = randomUUID(),
    account = `wallet:${user.id}:available`;
  try {
    expect(
      (
        await db
          .from("ledger_accounts")
          .insert({ id: account, kind: "liability", balance_pesewas: 450000 })
      ).error,
    ).toBeNull();
    expect(
      (
        await db.from("payout_methods").insert({
          id: method,
          user_id: user.id,
          type: "mobile_money",
          bank_code: "MTN",
          account_number_masked: "******4987",
          account_number_hash: randomUUID(),
          account_name: "Efua Owusu",
          recipient_code: `RCP_${randomUUID()}`,
          is_default: true,
          verified_at: new Date().toISOString(),
        })
      ).error,
    ).toBeNull();
    await page.goto("/wallet");
    await expect(
      page.getByText(
        "For larger payouts, use a bank account to avoid MoMo wallet limits.",
      ),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Withdraw GH₵ 4,500.00" }),
    ).toBeEnabled();
    const balance = await db
      .from("wallets")
      .select("available_pesewas")
      .eq("user_id", user.id)
      .single();
    expect(balance.data?.available_pesewas).toBe(450000);
    await page.getByRole("button", { name: "Withdraw GH₵ 4,500.00" }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    expect(
      (await db.from("payouts").select("id").eq("user_id", user.id)).data,
    ).toEqual([]);
    const challenge = await db.auth.admin.generateLink({
      type: "magiclink",
      email: user.email,
    });
    expect(challenge.error).toBeNull();
    await page
      .getByRole("dialog")
      .getByRole("textbox")
      .fill(challenge.data.properties!.email_otp);
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Confirm", exact: true })
      .click();
    await expect(
      page.getByText(
        "Your withdrawal is queued. You can follow it in payout history.",
      ),
    ).toBeVisible();
    const queued = await db
      .from("payouts")
      .select("amount_pesewas,status")
      .eq("user_id", user.id)
      .order("amount_pesewas", { ascending: false });
    expect(queued.data).toEqual([
      { amount_pesewas: 300000, status: "queued" },
      { amount_pesewas: 150000, status: "queued" },
    ]);
    await audit(page);
    await page.screenshot({
      path: "artifacts/l-pay-ui-wallet.png",
      fullPage: true,
    });
  } finally {
    const rows = await db.from("payouts").select("id").eq("user_id", user.id);
    for (const row of rows.data ?? [])
      await db.from("scheduled_tasks").delete().eq("ref_id", row.id);
    await db.from("payouts").delete().eq("user_id", user.id);
    await db.from("payout_methods").delete().eq("id", method);
    await db.from("ledger_accounts").delete().eq("id", account);
    await db.from("step_up_tokens").delete().eq("user_id", user.id);
  }
});

for (const outcome of ["orphan", "duplicate"] as const) {
  test(`service checkout exposes ${outcome} successful charge review and recovery`, async ({
    page,
    asUser,
    db,
  }) => {
    test.setTimeout(60000);
    const freelancer = await asUser("efua"),
      client = await asUser("kojo"),
      service = randomUUID(),
      contract = randomUUID(),
      milestone = randomUUID(),
      slug = `payment-review-${service}`;
    const must = (result: { error: unknown }) =>
      expect(result.error).toBeNull();
    let statusChecks = 0;
    let statusEvidence: unknown;
    try {
      must(
        await db.from("services").insert({
          id: service,
          freelancer_id: freelancer.id,
          status: "published",
          slug,
          title: "Bookkeeping payment review fixture",
          gallery: [
            { path: `${service}/${freelancer.id}/sample.pdf`, kind: "pdf" },
          ],
          description: "Monthly accounts for a small business.",
          category_id: "accounting-finance",
          subcategory_id: "bookkeeping",
          billing: "one_off",
          min_price_pesewas: 150000,
          tiers: [
            {
              key: "basic",
              name: "Basic",
              summary: "Monthly accounts",
              price_pesewas: 150000,
              delivery_days: 7,
              revisions: 1,
              features: ["Monthly accounts"],
            },
          ],
        }),
      );
      // An existing unpaid service order keeps this test's ownership and cleanup exact.
      must(
        await db.from("contracts").insert({
          id: contract,
          client_id: client.id,
          freelancer_id: freelancer.id,
          source: "service",
          service_id: service,
          tier_key: "basic",
          title: "Bookkeeping payment review fixture",
          type: "milestones",
          platform_fee_bps: 1000,
          processing_fee_bps: 195,
          config_version: 1,
          client_entity_type: "company",
          value_pesewas: 150000,
          requirements: { questions: [], answers: [], delivery_days: 7 },
        }),
      );
      must(
        await db.from("milestones").insert({
          id: milestone,
          contract_id: contract,
          seq: 1,
          kind: "milestone",
          title: "Basic",
          amount_pesewas: 150000,
          state: "awaiting_funding",
        }),
      );
      must(
        await db
          .from("contracts")
          .update({ current_milestone_id: milestone })
          .eq("id", contract),
      );
      await page.route("**/api/securepay/status/*", async (route) => {
        statusChecks++;
        const reference = decodeURIComponent(
          new URL(route.request().url()).pathname.split("/").at(-1)!,
        );
        const current = await db
          .from("payments")
          .select("id")
          .eq("reference", reference)
          .eq("contract_id", contract)
          .single();
        must(current);
        expect(current.data).not.toBeNull();
        must(
          await db
            .from("payments")
            .update({ status: "success" })
            .eq("id", current.data!.id),
        );
        let appliedPayment: string | null = null;
        if (outcome === "duplicate") {
          appliedPayment = randomUUID();
          must(
            await db.from("payments").insert({
              id: appliedPayment,
              client_id: client.id,
              freelancer_id: freelancer.id,
              contract_id: contract,
              milestone_id: milestone,
              reference: `gw-ui-${randomUUID()}`,
              attempt: 2,
              amount_pesewas: 150000,
              processing_fee_pesewas: 2925,
              total_pesewas: 152925,
              status: "success",
            }),
          );
        }
        must(
          await db
            .from("milestones")
            .update({
              state: outcome === "duplicate" ? "funded" : "awaiting_funding",
              payment_id: appliedPayment,
            })
            .eq("id", milestone),
        );
        // The real authenticated endpoint, rather than a mocked status response, supplies review evidence.
        const response = await route.fetch();
        statusEvidence = await response.json();
        await route.fulfill({ response });
      });
      await page.goto(`/s/${slug}`);
      await page
        .getByRole("button", { name: "Pay GH₵ 1,529.25", exact: true })
        .click();
      const sheet = page.getByRole("dialog");
      await sheet
        .getByRole("button", { name: "Pay GH₵ 1,529.25", exact: true })
        .click();
      await expect(
        sheet.locator('[data-payment-state="review"]'),
      ).toBeVisible();
      await expect(
        sheet.getByText(
          "This payment needs a refund or review. Check your payments for updates.",
        ),
      ).toBeVisible();
      await expect(
        sheet.getByRole("button", { name: "Pay GH₵ 1,529.25", exact: true }),
      ).toBeDisabled();
      await expect(
        sheet.getByRole("link", { name: "Payments", exact: true }),
      ).toHaveAttribute("href", "/wallet");
      await expect(
        sheet.getByRole("link", { name: "Payments", exact: true }),
      ).toBeFocused();
      await expect(page).toHaveURL(new RegExp(`/s/${slug}$`));
      expect(statusChecks).toBe(1);
      expect(statusEvidence).toMatchObject({
        paymentStatus: "success",
        fundingApplied: false,
      });
      await expect(
        page.locator('iframe[src^="https://checkout.paystack.com"]'),
      ).toHaveCount(0);
      await page.keyboard.press("Escape");
      await expect(page.getByRole("dialog")).toHaveCount(0);
      await expect(page.locator('[data-payment-state="review"]')).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Pay GH₵ 1,529.25", exact: true }),
      ).toBeDisabled();
      await audit(page);
      await page
        .locator('[data-payment-state="review"]')
        .getByRole("link", { name: "Payments", exact: true })
        .click();
      await expect(page).toHaveURL(/\/wallet$/);
      await expect(
        page.getByRole("heading", { name: "Basic", exact: true }).first(),
      ).toBeVisible();
    } finally {
      if (!page.isClosed()) await page.unroute("**/api/securepay/status/*");
      must(
        await db
          .from("milestones")
          .update({ payment_id: null })
          .eq("id", milestone),
      );
      must(
        await db
          .from("contracts")
          .update({ current_milestone_id: null })
          .eq("id", contract),
      );
      const paymentRows = await db
        .from("payments")
        .select("id")
        .eq("contract_id", contract);
      for (const p of paymentRows.data ?? [])
        must(await db.from("scheduled_tasks").delete().eq("ref_id", p.id));
      must(await db.from("payments").delete().eq("contract_id", contract));
      must(await db.from("milestones").delete().eq("contract_id", contract));
      const databaseUrl = process.env.DATABASE_URL!;
      expect(["localhost", "127.0.0.1"]).toContain(
        new URL(databaseUrl).hostname,
      );
      const cleanup = postgres(databaseUrl, { prepare: false });
      try {
        await cleanup.begin(async (tx) => {
          const fixture = await tx.unsafe(
            "select id from users where id=$1 and email=$2",
            [client.id, client.email],
          );
          expect(fixture).toHaveLength(1);
          await tx.unsafe("set local session_replication_role = replica");
          await tx.unsafe(
            "delete from contract_activity where contract_id=$1",
            [contract],
          );
        });
      } finally {
        await cleanup.end();
      }
      must(await db.from("contracts").delete().eq("id", contract));
      must(await db.from("services").delete().eq("id", service));
    }
  });
}
