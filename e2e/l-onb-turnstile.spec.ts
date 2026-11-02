import { test, expect } from "./fixtures/auth";
import type { Page } from "@playwright/test";
// Dedicated local run: start Next with NEXT_PUBLIC_TURNSTILE_SITE_KEY=onb-test-site-key;
// run this spec with E2E_TURNSTILE_FIXTURE=1. No Cloudflare or carrier request is made by the widget.
test.skip(
  process.env.E2E_TURNSTILE_FIXTURE !== "1",
  "Requires the dedicated fake-widget server configuration",
);
const widget = `(() => {
 let generation=0;
 const mounted=new Map();
 window.turnstile={
  render(element,options){
   const id=String(++generation),button=document.createElement('button');
   button.type='button';button.textContent='Solve test challenge';
   button.onclick=()=>{button.disabled=true;options.callback('fixture-token-'+id);};
   element.append(button);mounted.set(id,{button,options});return id;
  },
  remove(id){const old=mounted.get(id);old?.button.remove();mounted.delete(id);
   // A late old-widget callback must not restore a consumed response.
   old?.options.callback('stale-consumed-token');
  }
 };
})();`;
async function fakeWidget(page: Page) {
  const tokens: string[] = [];
  await page.route("https://challenges.cloudflare.com/turnstile/**", (route) =>
    route.fulfill({ contentType: "application/javascript", body: widget }),
  );
  page.on("request", (request) => {
    if (request.method() !== "POST" || !request.headers()["next-action"])
      return;
    const body = request.postData() ?? "";
    const token = body.match(/(?:fixture-token-\d+|stale-consumed-token)/)?.[0];
    if (token) tokens.push(token);
  });
  return tokens;
}
async function solve(page: Page) {
  await page
    .getByRole("button", { name: "Solve test challenge", exact: true })
    .click();
}
test("wrong password consumes its token and requires a fresh widget before retry", async ({
  page,
}) => {
  const tokens = await fakeWidget(page);
  await page.goto("/sign-in");
  await page.getByRole("button", { name: "Use email instead" }).click();
  await page
    .getByLabel("Email", { exact: true })
    .fill("missing-captcha-fixture@example.test");
  await page
    .getByLabel("Password", { exact: true })
    .fill("incorrect-disposable-password");
  const submit = page.getByRole("button", { name: "Sign in", exact: true });
  await expect(submit).toBeDisabled();
  await solve(page);
  await submit.click();
  await expect(page.locator('.gw-flow-error[role="alert"]')).toBeVisible();
  await expect(submit).toBeDisabled();
  await expect(
    page.getByRole("button", { name: "Solve test challenge" }),
  ).toBeEnabled();
  await solve(page);
  await submit.click();
  await expect.poll(() => tokens.length).toBe(2);
  expect(new Set(tokens).size).toBe(2);
  expect(tokens.every((token) => /^fixture-token-\d+$/.test(token))).toBe(true);
  await expect(submit).toBeDisabled();
});
test("repeated OTP resend attempts each use a new widget token", async ({
  page,
}) => {
  const tokens = await fakeWidget(page);
  await page.goto("/sign-in");
  await page.evaluate(() =>
    sessionStorage.setItem(
      "gw-otp",
      JSON.stringify({
        phone: "0241234567",
        signup: false,
        sentAt: Date.now() - 120000,
        requests: 1,
      }),
    ),
  );
  await page.goto("/verify-otp");
  const resend = page.getByRole("button", {
    name: "Send a new code",
    exact: true,
  });
  await solve(page);
  await resend.click();
  await expect.poll(() => tokens.length).toBe(1);
  await expect(resend).toBeDisabled();
  await expect(
    page.getByRole("button", { name: "Solve test challenge" }),
  ).toBeEnabled();
  await solve(page);
  await expect(resend).toBeEnabled();
  await resend.click();
  await expect.poll(() => tokens.length).toBe(2);
  expect(new Set(tokens).size).toBe(2);
  expect(tokens).not.toContain("stale-consumed-token");
});
test("settings step-up cancellation requests a fresh challenge", async ({
  page,
  asUser,
}) => {
  await asUser("adjoa");
  const tokens = await fakeWidget(page);
  await page.goto("/settings");
  const edit = page.getByRole("button", { name: "Edit", exact: true });
  await expect(edit).toBeDisabled();
  await solve(page);
  await edit.click();
  await expect.poll(() => tokens.length).toBe(1);
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(edit).toBeDisabled();
  await solve(page);
  await edit.click();
  await expect.poll(() => tokens.length).toBe(2);
  expect(new Set(tokens).size).toBe(2);
  expect(tokens).not.toContain("stale-consumed-token");
});
