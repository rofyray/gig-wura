import { randomUUID } from "node:crypto";
import { test, expect, createActorFactory } from "./fixtures/auth";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
const require = createRequire(import.meta.url);
const axeSource = readFileSync(
  require.resolve("axe-core", { paths: [resolve("apps/web")] }),
  "utf8",
);
test("admin suspends, reviews the affected contract and restores access with fresh scope checks", async ({
  page,
  context,
  baseURL,
  db,
}) => {
  test.setTimeout(120000);
  const factory = createActorFactory(context, baseURL!);
  const ids: string[] = [];
  const contractId = randomUUID(),
    title = `Suspension review ${contractId.slice(0, 8)}`;
  try {
    const freelancer = await factory.asUser("efua");
    ids.push(freelancer.id);
    const client = await factory.asUser("adjoa");
    ids.push(client.id);
    const admin = await factory.asUser("super");
    ids.push(admin.id);
    const { error } = await db.from("contracts").insert({
      id: contractId,
      client_id: client.id,
      freelancer_id: freelancer.id,
      source: "custom_offer",
      title,
      type: "milestones",
      state: "active",
      platform_fee_bps: 1000,
      processing_fee_bps: 195,
      config_version: 1,
      client_entity_type: "individual",
    });
    expect(error).toBeNull();
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto(`/admin/users?id=${freelancer.id}`);
    const control = page.locator(".admin-review-form").filter({
      has: page.getByRole("heading", { name: "Account access", exact: true }),
    });
    await control
      .getByRole("combobox", { name: "Reason", exact: true })
      .selectOption("scam");
    await control
      .getByLabel("Message to the person", { exact: true })
      .fill(
        "Our team reviewed the account activity and has suspended access while we resolve the concern.",
      );
    await control.getByRole("checkbox").check();
    await control
      .getByRole("button", { name: "Suspend account", exact: true })
      .click();
    await expect(
      control.getByRole("button", {
        name: "Restore account access",
        exact: true,
      }),
    ).toBeVisible();
    expect(
      (await db.from("users").select("status").eq("id", freelancer.id).single())
        .data?.status,
    ).toBe("suspended");
    await page.goto("/admin/disputes/reviews");
    const review = page
      .getByRole("article")
      .filter({ has: page.getByRole("heading", { name: title, exact: true }) });
    await expect(review).toBeVisible();
    await expect(
      review.getByRole("link", { name: "Review contract and payments" }),
    ).toHaveAttribute("href", `/admin/contracts?id=${contractId}`);
    await review
      .getByRole("link", { name: "Review contract and payments" })
      .click();
    await expect(
      page.getByRole("heading", { name: title, exact: true }),
    ).toBeVisible();
    await page.goto("/admin/disputes/reviews");
    await review
      .getByLabel("Review findings and next steps")
      .fill(
        "Reviewed the contract and payment records. The parties can continue this contract under support supervision.",
      );
    await review.getByRole("checkbox").check();
    await review
      .getByRole("button", { name: "Mark reviewed", exact: true })
      .focus();
    await page.keyboard.press("Enter");
    await expect(review).toHaveCount(0);
    expect(
      (await db.from("contracts").select("state").eq("id", contractId).single())
        .data?.state,
    ).toBe("active");
    await page.goto(`/admin/users?id=${freelancer.id}`);
    await control
      .getByLabel("Reason for restoring access")
      .fill(
        "The account concern is resolved and the team has approved restoring access.",
      );
    await control.getByRole("checkbox").check();
    // Keep the old menu and form visible while changing authoritative Auth metadata.
    const { data: actor } = await db.auth.admin.getUserById(admin.id);
    expect(
      (
        await db.auth.admin.updateUserById(admin.id, {
          app_metadata: {
            ...actor.user!.app_metadata,
            role: "admin",
            admin_scopes: ["support"],
          },
        })
      ).error,
    ).toBeNull();
    await control
      .getByRole("button", { name: "Restore account access", exact: true })
      .click();
    await expect(control.getByRole("status")).toBeVisible();
    expect(
      (await db.from("users").select("status").eq("id", freelancer.id).single())
        .data?.status,
    ).toBe("suspended");
    expect(
      (
        await db.auth.admin.updateUserById(admin.id, {
          app_metadata: {
            ...actor.user!.app_metadata,
            role: "admin",
            admin_scopes: ["super"],
          },
        })
      ).error,
    ).toBeNull();
    await control
      .getByRole("button", { name: "Restore account access", exact: true })
      .click();
    await expect(
      control.getByRole("button", { name: "Suspend account", exact: true }),
    ).toBeVisible();
    expect(
      (await db.from("users").select("status").eq("id", freelancer.id).single())
        .data?.status,
    ).toBe("active");
    for (const width of [360, 1280]) {
      await page.setViewportSize({ width, height: 900 });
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
  } finally {
    // Retain immutable audit rows and their foreign keys; anonymise only our fixture accounts.
    for (const id of ids) {
      const { data } = await db.auth.admin.getUserById(id);
      expect(data.user?.app_metadata.test_fixture).toBeTruthy();
      expect(
        (await db.from("notification_outbox").delete().eq("user_id", id)).error,
      ).toBeNull();
      expect(
        (await db.from("notifications").delete().eq("user_id", id)).error,
      ).toBeNull();
      expect(
        (
          await db
            .from("users")
            .update({
              display_name: "Deleted test account",
              email: null,
              phone_e164: null,
              status: "deleted",
            })
            .eq("id", id)
        ).error,
      ).toBeNull();
      expect(
        (
          await db
            .from("freelancer_profiles")
            .update({ published: false, headline: null, bio: null })
            .eq("user_id", id)
        ).error,
      ).toBeNull();
      expect((await db.auth.admin.deleteUser(id, true)).error).toBeNull();
    }
    expect(
      (
        await db
          .from("contracts")
          .update({ state: "completed", title: "Completed test contract" })
          .eq("id", contractId)
      ).error,
    ).toBeNull();
    await context.clearCookies({ name: /^sb-/ });
  }
});
