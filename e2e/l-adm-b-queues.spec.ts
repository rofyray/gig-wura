import { test, expect, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";
import postgres from "postgres";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { localSupabaseConfig } from "../scripts/local-only";
test.use({ trace: "off", video: "off", screenshot: "off" });
const config = localSupabaseConfig(),
  admin = createClient(config.url, config.serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  }),
  require = createRequire(import.meta.url),
  axeSource = readFileSync(
    require.resolve("axe-core", { paths: [resolve("apps/web")] }),
    "utf8",
  );
async function fixture(page: Page, baseURL: string) {
  const url = process.env.DATABASE_URL!;
  if (
    new URL(url).port !== "56322" ||
    !["127.0.0.1", "localhost"].includes(new URL(url).hostname)
  )
    throw new Error("Local DB only");
  const db = postgres(url),
    ids: string[] = [],
    mediaPaths: string[] = [],
    avatarPaths: string[] = [];
  let signOut = () => Promise.resolve();
  async function cleanup() {
    await signOut().catch(() => undefined);
    if (ids.length) {
      await db`delete from public.scheduled_tasks where ref_id in(select id from public.credentials where user_id=any(${ids}::uuid[]) union select id from public.payouts where user_id=any(${ids}::uuid[]))`;
      await db`delete from public.payouts where user_id=any(${ids}::uuid[])`;
      await db`delete from public.payout_methods where user_id=any(${ids}::uuid[])`;
      await db`delete from public.services where freelancer_id=any(${ids}::uuid[])`;
      await db`delete from public.notification_outbox where user_id=any(${ids}::uuid[])`;
      await db`delete from public.notifications where user_id=any(${ids}::uuid[])`;
      await db`delete from public.credentials where user_id=any(${ids}::uuid[])`;
      await db`delete from public.portfolio_items where user_id=any(${ids}::uuid[])`;
      await db`delete from public.freelancer_profiles where user_id=any(${ids}::uuid[])`;
      for (const id of ids) {
        const result = await admin.auth.admin.deleteUser(id, true);
        if (result.error) throw new Error("Fixture soft-delete failed");
        await db`update public.users set status='deleted',display_name='Deleted queue fixture',email=null,phone_e164=null,avatar_path=null where id=${id}`;
      }
    }
    if (mediaPaths.length) {
      const removed = await admin.storage
        .from("service-media")
        .remove(mediaPaths);
      if (removed.error) throw new Error("Fixture media cleanup failed");
    }
    if (avatarPaths.length) {
      const removed = await admin.storage.from("avatars").remove(avatarPaths);
      if (removed.error) throw new Error("Fixture avatar cleanup failed");
    }
    await db.end();
  }
  try {
    async function actor(scopes?: string[]) {
      const email = `admin-queue-${randomUUID()}@example.test`,
        password = randomUUID();
      const { data, error } = await admin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        app_metadata: {
          test_fixture: true,
          ...(scopes ? { role: "admin", admin_scopes: scopes } : {}),
        },
        user_metadata: {
          display_name: scopes
            ? "Queue test reviewer"
            : "Queue test freelancer",
        },
      });
      if (error || !data.user) throw new Error("Fixture creation failed");
      ids.push(data.user.id);
      return { id: data.user.id, email, password };
    }
    const reviewer = await actor(["super"]),
      freelancer = await actor();
    const client = createServerClient(config.url, config.anonKey, {
      cookies: {
        getAll: () => [],
        setAll: async (cookies) => {
          await page.context().addCookies(
            cookies.map((c) => ({
              name: c.name,
              value: c.value,
              url: baseURL,
              httpOnly: c.options.httpOnly ?? false,
              secure: false,
              sameSite: "Lax" as const,
            })),
          );
        },
      },
    });
    signOut = async () => {
      await client.auth.signOut();
    };
    if (
      (
        await client.auth.signInWithPassword({
          email: reviewer.email,
          password: reviewer.password,
        })
      ).error
    )
      throw new Error("Fixture login failed");
    const avatarPath = `${freelancer.id}/avatar.png`;
    avatarPaths.push(avatarPath);
    const avatarUpload = await admin.storage
      .from("avatars")
      .upload(
        avatarPath,
        Buffer.from(
          "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9Z14sAAAAASUVORK5CYII=",
          "base64",
        ),
        { contentType: "image/png" },
      );
    if (avatarUpload.error) throw new Error("Local avatar fixture failed");
    await db`update public.users set is_freelancer=true,avatar_path=${avatarPath} where id=${freelancer.id}`;
    await db`insert into public.freelancer_profiles(user_id,handle,headline,bio,category_ids,skills,tools,languages,application_status,kyc_status,application) values(${freelancer.id},${`queue-${freelancer.id.slice(0, 16)}`},'Bookkeeping for small businesses',${"I keep clear books and prepare careful monthly reports for small businesses. ".repeat(3)},array['accounting-finance'],array['Bookkeeping','Reporting','Reconciliation'],array['Excel'],'[{"code":"en","level":"fluent"}]','submitted','verified',${db.json({ submitted_at: "2000-01-01T00:00:00Z" })}::jsonb)`;
    await db`insert into public.portfolio_items(user_id,title,link) values(${freelancer.id},'Sample monthly report','https://example.test/sample')`;
    const serviceId = randomUUID(),
      mediaPath = `${serviceId}/${freelancer.id}/sample.png`;
    mediaPaths.push(mediaPath);
    const upload = await admin.storage
      .from("service-media")
      .upload(
        mediaPath,
        Buffer.from(
          "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9Z14sAAAAASUVORK5CYII=",
          "base64",
        ),
        { contentType: "image/png" },
      );
    if (upload.error) throw new Error("Local media fixture failed");
    await db`insert into public.services(id,freelancer_id,status,title,category_id,subcategory_id,description,gallery,tiers) values(${serviceId},${freelancer.id},'pending_review','Monthly bookkeeping for small shops','accounting-finance','bookkeeping','Clear monthly records and reports.',${db.json([{ path: mediaPath, kind: "image" }])}::jsonb,${db.json([{ key: "basic", name: "Monthly accounts", summary: "Clear records each month", price_pesewas: 15000, delivery_days: 7, revisions: 1, features: ["Monthly report"] }])}::jsonb)`;
    const [method] =
      await db`insert into public.payout_methods(user_id,type,bank_code,account_number_masked,account_number_hash,account_name,recipient_code) values(${freelancer.id},'mobile_money','MTN','*****4987',${randomUUID()},'Queue test freelancer','RCP_queue_fixture') returning id`;
    const [payout] =
      await db`insert into public.payouts(user_id,amount_pesewas,payout_method_id,recipient_code,reference,trigger,status) values(${freelancer.id},150001,${String(method!.id)},'RCP_queue_fixture',${`gw-po-${randomUUID()}`},'auto','on_hold') returning id`;
    const [credential] =
      await db`insert into public.credentials(user_id,body,member_number) values(${freelancer.id},'ACCA','QUEUE-TEST') returning id`;
    return {
      db,
      reviewerId: reviewer.id,
      freelancerId: freelancer.id,
      credentialId: String(credential!.id),
      serviceId,
      payoutId: String(payout!.id),
      cleanup,
    };
  } catch (error) {
    await cleanup();
    throw error;
  }
}

async function audit(page: Page) {
  await expect(
    page.locator(".gw-modal[data-entering], .gw-overlay[data-entering]"),
  ).toHaveCount(0);
  await page.evaluate(axeSource);
  const violations = await page.evaluate(async () => {
    const axe = (
      window as unknown as {
        axe: {
          run: (
            document: Document,
            options: unknown,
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
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
}
test("application and credential decisions, keyboard drawer and accessible responsive queues", async ({
  page,
  baseURL,
}, testInfo) => {
  const f = await fixture(page, baseURL!);
  try {
    await page.goto(`/admin/applications?id=${f.freelancerId}`);
    await expect(page.getByRole("dialog")).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Queue test freelancer", exact: true }),
    ).toBeVisible();
    await audit(page);
    await page.screenshot({
      path: testInfo.outputPath("application-review.png"),
      fullPage: true,
    });
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await test.step("Reopen the selected application", async () => {
      await page
        .locator(`a[href="/admin/applications?id=${f.freelancerId}"]`)
        .click({ timeout: 5000 });
    });
    await page
      .getByLabel("Reason for the audit record", { exact: true })
      .fill("Profile and identity checks meet the application requirements.");
    await page
      .getByRole("button", { name: "Save decision", exact: true })
      .click();
    await expect
      .poll(async () => {
        const [row] =
          await f.db`select application_status,published from public.freelancer_profiles where user_id=${f.freelancerId}`;
        return row;
      })
      .toMatchObject({ application_status: "approved", published: true });
    await page.goto(`/admin/verification?tab=credentials&id=${f.credentialId}`);
    await expect(page.getByRole("dialog")).toBeVisible();
    await page
      .getByLabel("Reason for the audit record", { exact: true })
      .fill("Professional register membership has been checked.");
    await page
      .getByRole("button", { name: "Save decision", exact: true })
      .click();
    await expect
      .poll(async () => {
        const [row] =
          await f.db`select status from public.credentials where id=${f.credentialId}`;
        return String(row!.status);
      })
      .toBe("verified");
    const [profile] =
      await f.db`select badges from public.freelancer_profiles where user_id=${f.freelancerId}`;
    expect(JSON.stringify(profile!.badges)).toContain("acca");
    await page.goto("/admin");
    await expect(
      page.getByRole("heading", { name: "Overview", exact: true }),
    ).toBeVisible();
    await audit(page);
    await page.screenshot({
      path: testInfo.outputPath("overview.png"),
      fullPage: true,
    });
  } finally {
    await f.cleanup();
  }
});
test("scope revocation is authoritative for an already-open decision form", async ({
  page,
  baseURL,
}) => {
  const f = await fixture(page, baseURL!);
  try {
    await page.goto(`/admin/verification?tab=credentials&id=${f.credentialId}`);
    await expect(page.getByRole("dialog")).toBeVisible();
    await page
      .getByLabel("Reason for the audit record", { exact: true })
      .fill("This action must be rejected after scope removal.");
    await admin.auth.admin.updateUserById(f.reviewerId, {
      app_metadata: { role: "admin", admin_scopes: ["support"] },
    });
    await page
      .getByRole("button", { name: "Save decision", exact: true })
      .click();
    await expect(page.locator('[role="dialog"] [role="status"]')).toBeVisible();
    const [row] =
      await f.db`select status from public.credentials where id=${f.credentialId}`;
    expect(row!.status).toBe("submitted");
    await page.reload();
    await expect(page.getByRole("dialog")).toHaveCount(0);
  } finally {
    await f.cleanup();
  }
});

test("service moderation and finance hold release enforce the typed amount", async ({
  page,
  baseURL,
}) => {
  const f = await fixture(page, baseURL!);
  try {
    await f.db`update public.freelancer_profiles set application_status='approved',published=true where user_id=${f.freelancerId}`;
    await page.goto(`/admin/moderation?page=10000&id=${f.serviceId}`);
    await expect(page.getByRole("dialog")).toBeVisible();
    await page
      .getByLabel("Reason for the audit record", { exact: true })
      .fill("Service scope and sample meet the publication requirements.");
    await page
      .getByRole("button", { name: "Save decision", exact: true })
      .click();
    await expect
      .poll(async () => {
        const [row] =
          await f.db`select status from public.services where id=${f.serviceId}`;
        return String(row!.status);
      })
      .toBe("published");
    await expect(
      page.getByRole("status").filter({ hasText: "Decision saved." }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Close", exact: true }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(
      page
        .getByRole("status")
        .filter({ hasText: "Nothing needs review here." }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Previous", exact: true }),
    ).toHaveAttribute("href", "/admin/moderation?page=9999");
    await page.goto(`/admin/payments?id=${f.payoutId}`);
    await expect(page.getByRole("dialog")).toBeVisible();
    await expect(page.getByText("*****4987", { exact: true })).toBeVisible();
    await page
      .getByLabel("Reason for the audit record", { exact: true })
      .fill("Account hold reviewed and cleared for payout.");
    const confirm = page.getByRole("button", { name: "Confirm", exact: true });
    await expect(confirm).toBeDisabled();
    await page.getByRole("textbox", { name: /Type 1500.01/ }).fill("1500.00");
    await expect(confirm).toBeDisabled();
    await page.getByRole("textbox", { name: /Type 1500.01/ }).fill("1500.01");
    await confirm.click();
    await expect
      .poll(async () => {
        const [row] =
          await f.db`select status from public.payouts where id=${f.payoutId}`;
        return String(row!.status);
      })
      .toBe("queued");
  } finally {
    await f.cleanup();
  }
});

test("latest reconciliation renders a negative balance difference without losing the page", async ({
  page,
  baseURL,
}) => {
  const f = await fixture(page, baseURL!),
    eventId = randomUUID();
  try {
    await f.db`insert into public.safety_events(id,type,user_id,detail) values(${eventId},'payment_anomaly',${f.reviewerId},${f.db.json({ reason: "reconcile_completed", checkedAt: new Date().toISOString(), transactions: 7, transfers: 3, mismatchCount: 1, balanceDelta: -125 })}::jsonb)`;
    await page.goto("/admin/payments?tab=reconcile");
    await expect(
      page.getByRole("heading", { name: "Latest reconciliation", exact: true }),
    ).toBeVisible();
    await expect(page.getByText("−GH₵ 1.25", { exact: true })).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Run dry-run now", exact: true }),
    ).toBeVisible();
  } finally {
    await f.db`delete from public.safety_events where id=${eventId} and user_id=${f.reviewerId}`;
    await f.cleanup();
  }
});
