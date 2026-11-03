import { randomUUID } from "node:crypto";
import { test, expect } from "./fixtures/auth";

test("signed-out admin entry returns to the admin dashboard after email sign-in", async ({
  page,
  db,
}) => {
  const email = `e2e-admin-entry-${randomUUID()}@example.test`;
  const password = randomUUID();
  const { data, error } = await db.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    app_metadata: { role: "admin", admin_scopes: ["super"] },
  });
  if (error || !data.user) throw new Error("Admin fixture creation failed");
  try {
    await page.goto("/admin");
    await expect(page).toHaveURL(/\/sign-in\?next=%2Fadmin$/);
    if (process.env.E2E_DEMO_MODE !== "1")
      await page.getByRole("button", { name: "Use email instead" }).click();
    await page.getByLabel("Email", { exact: true }).fill(email);
    await page.getByLabel("Password", { exact: true }).fill(password);
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(page).toHaveURL(/\/admin$/);
    await expect(page.locator(".admin-shell")).toBeVisible();
    expect(
      (await page.context().cookies()).find(
        (cookie) => cookie.name === "gw-auth-next",
      ),
    ).toBeUndefined();
  } finally {
    await page.goto("about:blank");
    const removed = await db.auth.admin.deleteUser(data.user.id);
    expect(removed.error, "Admin fixture cleanup").toBeNull();
  }
});

test("ordinary signed-in accounts cannot enter admin", async ({
  page,
  asUser,
  baseURL,
}) => {
  await asUser("adjoa");
  const response = await page.request.get("/admin", { maxRedirects: 0 });
  expect(response.status()).toBe(307);
  expect(new URL(response.headers().location!, baseURL).pathname).toBe("/");
});
