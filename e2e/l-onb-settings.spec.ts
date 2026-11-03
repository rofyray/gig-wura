import { test, expect } from "./fixtures/auth";
test("settings saves account name and notification preferences", async ({
  page,
  asUser,
  db,
}) => {
  const actor = await asUser("adjoa");
  await page.goto("/settings");
  await page.getByLabel("Name", { exact: true }).fill("Adjoa Studio");
  await page.getByRole("button", { name: "Save", exact: true }).first().click();
  await expect(page.getByText("Settings saved", { exact: true })).toBeVisible();
  await page
    .getByRole("checkbox", { name: "New messages", exact: true })
    .focus();
  await page.keyboard.press("Space");
  await page.getByRole("button", { name: "Save", exact: true }).last().click();
  await expect
    .poll(async () => {
      const result = await db
        .from("users")
        .select("notification_prefs")
        .eq("id", actor.id)
        .single();
      return (
        result.data?.notification_prefs as {
          email?: { message_received?: boolean };
        }
      )?.email?.message_received;
    })
    .toBe(false);
  await page.reload();
  await expect(page.getByLabel("Name", { exact: true })).toHaveValue(
    "Adjoa Studio",
  );
  await expect(
    page.getByRole("checkbox", { name: "New messages", exact: true }),
  ).not.toBeChecked();
  await page
    .getByRole("button", { name: "Request deletion", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(
    page
      .getByRole("dialog")
      .getByRole("button", { name: "Request deletion", exact: true }),
  ).toBeDisabled();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
});
test("credential submission and expiry statuses are visible", async ({
  page,
  asUser,
  db,
}) => {
  const actor = await asUser("akosua");
  try {
    await page.goto("/profile/edit");
    await page
      .getByLabel("Membership number", { exact: true })
      .fill("LOCAL-MEMBER-123");
    await page.getByRole("button", { name: "Submit", exact: true }).click();
    await expect(
      page.getByText(
        "Submitted. We usually check memberships within two working days.",
      ),
    ).toBeVisible();
    await db
      .from("credentials")
      .update({ status: "expired" })
      .eq("user_id", actor.id);
    await page.reload();
    await expect(
      page.getByText(
        "This credential has expired. Submit your renewed membership.",
      ),
    ).toBeVisible();
  } finally {
    await db.from("credentials").delete().eq("user_id", actor.id);
  }
});
test("public profile has sharing metadata and no capture SDK", async ({
  page,
  asUser,
  db,
}) => {
  const actor = await asUser("efua");
  const profile = await db
    .from("freelancer_profiles")
    .select("handle")
    .eq("user_id", actor.id)
    .single();
  await page.goto(`/f/${profile.data!.handle}`);
  await expect(
    page.getByRole("heading", { name: "Efua Owusu", exact: true }),
  ).toBeVisible();
  await expect(page.locator('meta[property="og:title"]')).toHaveAttribute(
    "content",
    "Efua Owusu",
  );
  await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute(
    "content",
    "summary_large_image",
  );
  await expect(page.locator('script[src*="usesmileid"]')).toHaveCount(0);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});
test("optional profile rates can be saved and cleared", async ({
  page,
  asUser,
  db,
}) => {
  const actor = await asUser("akosua");
  await page.goto("/profile/edit");
  await page
    .getByRole("button", { name: "5. Your rates", exact: true })
    .click();
  await page.getByLabel("Hourly guide", { exact: true }).fill("125.50");
  await page.getByRole("button", { name: "Save", exact: true }).first().click();
  await expect
    .poll(async () => {
      const row = await db
        .from("freelancer_profiles")
        .select("hourly_guide_pesewas")
        .eq("user_id", actor.id)
        .single();
      return row.data?.hourly_guide_pesewas;
    })
    .toBe(12550);
  await expect(
    page.getByRole("status").filter({ hasText: "Saved" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Save", exact: true }).first(),
  ).toBeEnabled();
  await page.getByLabel("Hourly guide", { exact: true }).fill("");
  await page.getByRole("button", { name: "Save", exact: true }).first().click();
  await expect
    .poll(async () => {
      const row = await db
        .from("freelancer_profiles")
        .select("hourly_guide_pesewas")
        .eq("user_id", actor.id)
        .single();
      return row.data?.hourly_guide_pesewas;
    })
    .toBe(null);
});
test("ready export link belongs to its owner and is not consumed on page load", async ({
  page,
  asUser,
  db,
}) => {
  const actor = await asUser("adjoa");
  const id = crypto.randomUUID();
  const insert = await db.from("data_rights_requests").insert({
    id,
    user_id: actor.id,
    kind: "export",
    status: "ready",
    storage_path: `${actor.id}/${id}.json`,
    expires_at: new Date(Date.now() + 3600000).toISOString(),
  });
  expect(insert.error).toBeNull();
  try {
    await page.goto(`/settings/privacy?requestId=${id}`);
    await expect(
      page.getByRole("link", { name: "Download my data", exact: true }),
    ).toBeVisible();
    expect(
      await page
        .getByRole("link", { name: "Download my data", exact: true })
        .evaluate((element) =>
          new URL((element as HTMLAnchorElement).href).pathname.startsWith(
            "/api/data-export/",
          ),
        ),
    ).toBe(true);
    const row = await db
      .from("data_rights_requests")
      .select("consumed_at")
      .eq("id", id)
      .single();
    expect(row.data?.consumed_at).toBeNull();
    await asUser("kojo");
    await page.goto(`/settings/privacy?requestId=${id}`);
    await expect(page.locator('.gw-flow-error[role="alert"]')).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Download my data", exact: true }),
    ).toHaveCount(0);
  } finally {
    await db.from("data_rights_requests").delete().eq("id", id);
  }
});

test("rejected application shows the review reason and support destination", async ({
  page,
  asUser,
  db,
}) => {
  const actor = await asUser("akosua");
  const changed = await db
    .from("freelancer_profiles")
    .update({
      application_status: "rejected",
      application: {
        reasons: ["duplicate_account"],
        note: "Contact our support team.",
      },
    })
    .eq("user_id", actor.id);
  expect(changed.error).toBeNull();
  await page.goto("/onboarding/status");
  await expect(
    page.getByRole("heading", { name: "We can't approve this profile" }),
  ).toBeVisible();
  await expect(page.getByText("Contact our support team.")).toBeVisible();
  await expect(
    page.getByRole("link", { name: "talk to us on WhatsApp" }),
  ).toHaveAttribute("href", "/support");
});
