import { randomUUID } from "node:crypto";
import { test, expect } from "./fixtures/auth";
test("email service continuation requires onboarding and consumes a protected cookie", async ({
  page,
  db,
}) => {
  const email = `onb-auth-${randomUUID()}@example.test`,
    password = randomUUID();
  const created = await db.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { display_name: "Auth flow fixture" },
  });
  if (created.error || !created.data.user)
    throw new Error("Fixture creation failed");
  const id = created.data.user.id;
  try {
    await page.goto(
      "/sign-in?next=" + encodeURIComponent("/s/local-service?tier=standard"),
    );
    if (process.env.E2E_DEMO_MODE !== "1")
      await page.getByRole("button", { name: "Use email instead" }).click();
    await page.getByLabel("Email", { exact: true }).fill(email);
    await page.getByLabel("Password", { exact: true }).fill(password);
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(
      page.getByRole("heading", { name: "What brings you to GigWura?" }),
    ).toBeVisible();
    const intent = (await page.context().cookies()).find(
      (cookie) => cookie.name === "gw-auth-next",
    );
    expect(intent?.httpOnly).toBe(true);
    expect(intent?.sameSite).toBe("Lax");
    await page.getByRole("checkbox", { name: "I want to hire" }).focus();
    await page.keyboard.press("Space");
    await page.getByRole("button", { name: "Continue", exact: true }).click();
    await page
      .getByLabel("Your name or business name")
      .fill("Return flow studio");
    await page
      .getByRole("button", { name: "What kind of business is it?" })
      .click();
    await page.getByRole("option", { name: "Just me", exact: true }).click();
    await page.getByRole("button", { name: "Continue", exact: true }).click();
    await page
      .getByRole("button", { name: "Region Region", exact: true })
      .click();
    await page
      .getByRole("option", { name: "Greater Accra", exact: true })
      .click();
    await page.getByRole("button", { name: "Done", exact: true }).click();
    await expect(page).toHaveURL(/\/s\/local-service\?tier=standard$/);
    expect(
      (await page.context().cookies()).find(
        (cookie) => cookie.name === "gw-auth-next",
      ),
    ).toBeUndefined();
  } finally {
    await db.auth.admin.deleteUser(id);
  }
});
test("OTP resend is countdown-bound and persists after refresh", async ({
  page,
}) => {
  await page.goto("/sign-in");
  await page.evaluate(() =>
    sessionStorage.setItem(
      "gw-otp",
      JSON.stringify({
        phone: "0241234567",
        signup: false,
        sentAt: Date.now(),
        requests: 1,
      }),
    ),
  );
  await page.goto("/verify-otp");
  await expect(
    page.getByRole("textbox", { name: "Enter the code" }),
  ).toHaveAttribute("autocomplete", "one-time-code");
  await expect(
    page.getByRole("textbox", { name: "Enter the code" }),
  ).toHaveAttribute("inputmode", "numeric");
  await expect(
    page.getByRole("button", { name: /You can ask for a new code/ }),
  ).toBeDisabled();
  await page.reload();
  await expect(
    page.getByRole("button", { name: /You can ask for a new code/ }),
  ).toBeDisabled();
  await page.evaluate(() => sessionStorage.removeItem("gw-otp"));
});

test("continuation rejects a forged external cookie", async ({
  page,
  asUser,
  db,
  baseURL,
}) => {
  const actor = await asUser("adjoa");
  await db
    .from("users")
    .update({ onboarding: { client: "done" } })
    .eq("id", actor.id);
  await page.context().addCookies([
    {
      name: "gw-auth-next",
      value: "//evil.test",
      url: baseURL!,
      httpOnly: true,
      sameSite: "Lax",
    },
  ]);
  const response = await page.request.get("/onboarding/continue", {
    maxRedirects: 0,
  });
  expect(response.status()).toBe(307);
  expect(new URL(response.headers()["location"]!, baseURL).pathname).toBe(
    "/dashboard",
  );
  expect(new URL(response.headers()["location"]!, baseURL).origin).toBe(
    new URL(baseURL!).origin,
  );
});
