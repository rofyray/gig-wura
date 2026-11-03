import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { test, expect } from "./fixtures/auth";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
const require = createRequire(import.meta.url);
const axeSource = readFileSync(
  require.resolve("axe-core", { paths: [resolve("apps/web")] }),
  "utf8",
);
test("auth works at 360px with numeric phone, keyboard and no SDK", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/sign-up");
  await expect(
    page.getByRole("heading", { name: "Join GigWura" }),
  ).toBeVisible();
  if (process.env.E2E_DEMO_MODE === "1") {
    await expect(page.getByLabel("Phone number")).toHaveCount(0);
    await expect(page.getByRole("button", { name: /Google/ })).toHaveCount(0);
  } else {
    await expect(page.getByLabel("Phone number")).toHaveAttribute(
      "inputmode",
      "tel",
    );
    await page.getByRole("button", { name: "Use email instead" }).click();
  }
  await expect(page.getByLabel("Email", { exact: true })).toBeVisible();
  await page.getByLabel("Email", { exact: true }).fill("person@example.test");
  await page.keyboard.press("Tab");
  await expect(page.getByLabel("Password", { exact: true })).toBeFocused();
  expect(await page.locator('script[src*="usesmileid"]').count()).toBe(0);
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
          ) => Promise<{ violations: unknown[] }>;
        };
      }
    ).axe;
    return (
      await axe.run(document, {
        runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21aa"] },
      })
    ).violations;
  });
  expect(violations).toEqual([]);
});
test("client saves first step, refreshes and completes", async ({
  page,
  asUser,
}) => {
  await asUser("ama-new");
  await page.goto("/onboarding/start");
  await page.getByRole("checkbox", { name: "I want to hire" }).focus();
  await page.keyboard.press("Space");
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(page).toHaveURL(/onboarding\/client/);
  await page.getByLabel("Your name or business name").fill("Ama Studio");
  await page
    .getByRole("button", { name: "What kind of business is it?" })
    .click();
  await page.getByRole("option", { name: "Just me", exact: true }).click();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(page.getByLabel("Town or city")).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Your name or business name")).toHaveValue(
    "Ama Studio",
  );
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page
    .getByRole("button", { name: "Region Region", exact: true })
    .click();
  await page
    .getByRole("option", { name: "Greater Accra", exact: true })
    .click();
  await page.getByLabel("Town or city").fill("Accra");
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await expect(page).toHaveURL(/dashboard/);
});
test("unpublished profile is private; KYC cancel unlocks a new capture", async ({
  page,
  asUser,
  db,
}) => {
  const actor = await asUser("akosua");
  const { data } = await db
    .from("freelancer_profiles")
    .select("handle")
    .eq("user_id", actor.id)
    .single();
  const response = await page.goto(`/f/${data!.handle}`);
  expect(response?.status()).toBe(404);
  await page.goto("/onboarding/verify");
  await page.getByRole("button", { name: "Start verification" }).click();
  await page.getByRole("checkbox").focus();
  await page.keyboard.press("Space");
  await page.getByRole("button", { name: "I agree, continue" }).click();
  await page.getByLabel("Ghana Card number").fill("GHA-123456780-0");
  await page.getByRole("button", { name: "Open camera" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.getByRole("button", { name: "Open camera" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await db.from("kyc_verifications").delete().eq("user_id", actor.id);
});
for (const [digit, result] of [
  ["0", "Your ID is verified"],
  ["1", "We couldn't find that Ghana Card number"],
  ["3", "We couldn't confirm the selfie was taken live"],
  ["7", "Our team needs to take a closer look"],
] as const) {
  test(`KYC mock ${digit} reaches the correct result`, async ({
    page,
    asUser,
    db,
  }) => {
    test.skip(
      process.env.E2E_DEV_UI !== "1" && process.env.E2E_DEMO_MODE !== "1",
      "Explicit demo capture only",
    );
    const actor = await asUser("akosua");
    try {
      await page.goto("/onboarding/verify");
      await page.getByRole("button", { name: "Start verification" }).click();
      await page.getByRole("checkbox").focus();
      await page.keyboard.press("Space");
      await page.getByRole("button", { name: "I agree, continue" }).click();
      const digits = String(Math.floor(Math.random() * 900000000) + 100000000);
      await page.getByLabel("Ghana Card number").fill(`GHA-${digits}-${digit}`);
      await page.getByRole("button", { name: "Open camera" }).click();
      await page
        .getByRole("button", { name: "Complete test verification" })
        .click();
      await expect(page.getByText(result, { exact: false })).toBeVisible();
      if (digit === "3")
        await expect(
          page.getByText("You have 2 tries left today."),
        ).toBeVisible();
    } finally {
      await db.from("safety_events").delete().eq("user_id", actor.id);
      await db.from("notification_outbox").delete().eq("user_id", actor.id);
      await db.from("notifications").delete().eq("user_id", actor.id);
      await db.from("kyc_verifications").delete().eq("user_id", actor.id);
    }
  });
}
for (const outcome of ["0", "3"] as const)
  test(`freelancer saved profile, uploads and KYC outcome ${outcome}`, async ({
    page,
    asUser,
    db,
  }) => {
    test.setTimeout(60000);
    test.skip(
      process.env.E2E_DEV_UI !== "1" && process.env.E2E_DEMO_MODE !== "1",
      "Explicit demo capture only",
    );
    const actor = await asUser("akosua");
    let uploaded: string[] = [];
    try {
      await page.goto("/onboarding/freelancer");
      const image = await page.evaluate(() => {
        const c = document.createElement("canvas");
        c.width = 400;
        c.height = 400;
        const x = c.getContext("2d")!;
        x.fillStyle = "#eeeeee";
        x.fillRect(0, 0, 400, 400);
        return c.toDataURL("image/png").split(",")[1]!;
      });
      await page.getByLabel("Profile photo", { exact: true }).setInputFiles({
        name: "portrait.png",
        mimeType: "image/png",
        buffer: Buffer.from(image, "base64"),
      });
      await expect(page.locator("img.gw-flow-image")).toBeVisible();
      await page.getByRole("button", { name: "Continue", exact: true }).click();
      await expect(
        page.getByRole("heading", { name: "About you", exact: true }),
      ).toBeVisible();
      await page
        .getByLabel("Headline", { exact: true })
        .fill("Bookkeeping for shops");
      await page
        .getByLabel("About you", { exact: true })
        .fill(
          "I help Ghanaian shops keep accurate books, reconcile bank accounts and prepare useful reports so owners can plan their next month with confidence.",
        );
      await page.getByRole("button", { name: "Continue", exact: true }).click();
      await expect(
        page.getByRole("heading", { name: "What you do", exact: true }),
      ).toBeVisible();
      await page
        .getByRole("combobox", { name: "Skills", exact: true })
        .fill("Bookkeeping, Excel, Reporting");
      await page
        .getByRole("combobox", { name: "Skills", exact: true })
        .press("Enter");
      await page.getByRole("button", { name: "Continue", exact: true }).click();
      await expect(
        page.getByRole("heading", {
          name: "Languages you work in",
          exact: true,
        }),
      ).toBeVisible();
      await expect(
        page.getByRole("checkbox", { name: "English", exact: true }),
      ).toBeEnabled();
      await page
        .getByRole("checkbox", { name: "English", exact: true })
        .focus();
      await page.keyboard.press("Space");
      await page.getByRole("button", { name: "Continue", exact: true }).click();
      await expect(
        page.getByRole("heading", { name: "Your rates", exact: true }),
      ).toBeVisible();
      await page.getByRole("button", { name: "Continue", exact: true }).click();
      await expect(
        page.getByRole("heading", { name: "Work experience", exact: true }),
      ).toBeVisible();
      await page.getByRole("button", { name: "Continue", exact: true }).click();
      await expect(
        page.getByRole("heading", { name: "Your work", exact: true }),
      ).toBeVisible();
      await page.getByLabel("Title", { exact: true }).fill("A monthly report");
      await page.getByLabel("Upload", { exact: true }).setInputFiles({
        name: "report.png",
        mimeType: "image/png",
        buffer: Buffer.from(image, "base64"),
      });
      await page
        .getByRole("button", { name: "Add a sample", exact: true })
        .click();
      await expect(
        page.getByRole("heading", { name: "A monthly report" }),
      ).toBeVisible();
      const { data: items } = await db
        .from("portfolio_items")
        .select("media")
        .eq("user_id", actor.id);
      uploaded = (items ?? []).flatMap((i) =>
        (i.media as { path: string; thumb_path?: string }[]).flatMap((m) => [
          m.path,
          ...(m.thumb_path ? [m.thumb_path] : []),
        ]),
      );
      expect(uploaded.length).toBe(2);
      await page.getByRole("button", { name: "Continue", exact: true }).click();
      await page.getByRole("link", { name: "Start verification" }).click();
      await page.getByRole("button", { name: "Start verification" }).click();
      await page.getByRole("checkbox").focus();
      await page.keyboard.press("Space");
      await page.getByRole("button", { name: "I agree, continue" }).click();
      await page
        .getByLabel("Ghana Card number")
        .fill(
          `GHA-${String(Math.floor(Math.random() * 900000000) + 100000000)}-${outcome}`,
        );
      await page.getByRole("button", { name: "Open camera" }).click();
      await page
        .getByRole("button", { name: "Complete test verification" })
        .click();
      await expect(
        page.getByText(
          outcome === "0"
            ? "Your ID is verified"
            : "We couldn't confirm the selfie was taken live",
          { exact: false },
        ),
      ).toBeVisible();
      await page.getByRole("link", { name: "Continue", exact: true }).click();
      await page.getByRole("button", { name: "9. Review and submit" }).click();
      if (outcome === "3") {
        await expect(
          page.getByRole("button", { name: "Submit for review" }),
        ).toBeDisabled();
        await expect(
          page.getByText("Finish these first: Verify your Ghana Card"),
        ).toBeVisible();
        return;
      }
      await expect(
        page.getByRole("button", { name: "Submit for review" }),
      ).toBeEnabled();
      await page.getByRole("button", { name: "Submit for review" }).click();
      await expect(
        page.getByRole("heading", { name: "Your profile is with our team" }),
      ).toBeVisible();
      await promisify(execFile)(process.execPath, [
        "--conditions=react-server",
        "--import",
        "tsx",
        "e2e/fixtures/onboarding-admin.ts",
        actor.id,
        "changes_requested",
      ]);
      await page.reload();
      await expect(
        page.getByRole("heading", { name: "A few changes needed" }),
      ).toBeVisible();
      await expect(
        page.getByText("Please review the profile before resubmitting."),
      ).toBeVisible();
      await page.getByRole("link", { name: "Edit", exact: true }).click();
      await page.getByRole("button", { name: "9. Review and submit" }).click();
      await page.getByRole("button", { name: "Submit for review" }).click();
      await expect(
        page.getByRole("heading", { name: "Your profile is with our team" }),
      ).toBeVisible();
      await promisify(execFile)(process.execPath, [
        "--conditions=react-server",
        "--import",
        "tsx",
        "e2e/fixtures/onboarding-admin.ts",
        actor.id,
      ]);
      await page.reload();
      await expect(
        page.getByRole("heading", {
          name: "You're approved. Welcome to GigWura!",
        }),
      ).toBeVisible();
      const profile = await db
        .from("freelancer_profiles")
        .select("handle")
        .eq("user_id", actor.id)
        .single();
      await page.goto(`/f/${profile.data!.handle}`);
      await expect(
        page.getByRole("heading", { name: "Akosua Darko", exact: true }),
      ).toBeVisible();
      await expect(
        page.getByText("ID verified", { exact: true }),
      ).toBeVisible();
    } finally {
      await db.storage.from("avatars").remove([`${actor.id}/avatar.webp`]);
      if (uploaded.length) await db.storage.from("portfolio").remove(uploaded);
      await db.from("portfolio_items").delete().eq("user_id", actor.id);
      await db.from("safety_events").delete().eq("user_id", actor.id);
      await db.from("notification_outbox").delete().eq("user_id", actor.id);
      await db.from("notifications").delete().eq("user_id", actor.id);
      await db.from("kyc_verifications").delete().eq("user_id", actor.id);
    }
  });
