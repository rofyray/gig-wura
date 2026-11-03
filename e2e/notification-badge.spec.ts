import { randomUUID } from "node:crypto";
import { test, expect } from "./fixtures/auth";

test("notification badge uses the full unread total and clears after reading", async ({
  page,
  asUser,
  db,
}) => {
  const actor = await asUser("adjoa");
  const rows = Array.from({ length: 101 }, (_, index) => ({
    id: randomUUID(),
    user_id: actor.id,
    type: "account_status" as const,
    title_key: "notif.account_status.title",
    body_key: "notif.account_status.body",
    params: { status: "active" },
    href: "/notifications",
    created_at: new Date(Date.now() - index * 1000).toISOString(),
  }));
  try {
    const inserted = await db.from("notifications").insert(rows);
    expect(inserted.error).toBeNull();
    await page.goto("/notifications");
    const trigger = page.locator(".gw-notification-trigger");
    await expect(trigger).toHaveAccessibleName(
      "Notifications: 101 unread notifications",
    );
    await expect(page.locator(".gw-notification-badge")).toHaveText("99+");
    await trigger.focus();
    await page.keyboard.press("Enter");
    await expect(trigger).toHaveAttribute("aria-expanded", "true");
    await expect(page.locator(".gw-notification-items a")).toHaveCount(10);
    await page.keyboard.press("Escape");
    await expect(trigger).toHaveAttribute("aria-expanded", "false");
    await expect(trigger).toBeFocused();
    await trigger.click();
    await page.locator(".gw-notification-items a").first().click();
    await expect(trigger).toHaveAccessibleName(
      "Notifications: 100 unread notifications",
    );
    await page.getByRole("button", { name: /mark all as read/i }).click();
    await expect(page.locator(".gw-notification-badge")).toHaveCount(0);
    await expect(trigger).toHaveAccessibleName("Notifications");
    await expect
      .poll(async () => {
        const result = await db
          .from("notifications")
          .select("id", { count: "exact", head: true })
          .eq("user_id", actor.id)
          .is("read_at", null);
        if (result.error)
          throw new Error("Could not verify notification fixture");
        return result.count;
      })
      .toBe(0);
    await trigger.click();
    await page
      .getByRole("heading", { name: "Notifications", exact: true })
      .click();
    await expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  } finally {
    await page.goto("about:blank");
    const removed = await db
      .from("notifications")
      .delete()
      .eq("user_id", actor.id);
    expect(removed.error).toBeNull();
  }
});
