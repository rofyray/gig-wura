import { test, expect } from "./fixtures/test";

test("installable manifest and private-data-safe offline fallback", async ({
  page,
  context,
  request,
}) => {
  test.skip(
    process.env.E2E_DEV_UI === "1",
    "Service worker registers only in production",
  );
  const manifestResponse = await request.get("/manifest.webmanifest");
  expect(manifestResponse.ok()).toBe(true);
  const manifest = (await manifestResponse.json()) as {
    display: string;
    icons: { src: string; sizes: string }[];
  };
  expect(manifest.display).toBe("standalone");
  expect(manifest.icons.map((icon: { sizes: string }) => icon.sizes)).toEqual([
    "192x192",
    "512x512",
  ]);
  for (const icon of manifest.icons as { src: string }[])
    expect((await request.get(icon.src)).ok()).toBe(true);
  await page.goto("/");
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await expect
    .poll(() =>
      page.evaluate(() => Boolean(navigator.serviceWorker.controller)),
    )
    .toBe(true);
  const cdp = await context.newCDPSession(page);
  await cdp.send("Page.enable");
  const installability = await cdp.send("Page.getInstallabilityErrors");
  expect(installability.installabilityErrors).toEqual([]);
  await page.goto("/offline");
  const entries = await page.evaluate(async () => {
    const names = (await caches.keys()).filter((name) =>
      name.startsWith("gigwura-"),
    );
    return Promise.all(
      names.map(async (name) =>
        (await (await caches.open(name)).keys()).map(
          (entry) => new URL(entry.url).pathname,
        ),
      ),
    );
  });
  expect(entries.flat()).toEqual(["/offline-fallback"]);
  await context.setOffline(true);
  try {
    await page.goto("/dashboard");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "You're offline. Check your data or Wi-Fi.",
    );
    expect(await page.locator("script").count()).toBe(0);
  } finally {
    await context.setOffline(false);
  }
});
