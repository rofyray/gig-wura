import { defineConfig, devices } from "@playwright/test";
import { existsSync } from "node:fs";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");
process.env.OPS_EMAIL ??= "gigwura-e2e-ops@example.test";

const baseURL = process.env.E2E_BASE_URL ?? "http://127.0.0.1:3000";
const devUI = process.env.E2E_DEV_UI === "1";

export default defineConfig({
  testDir: "./e2e",
  globalSetup: "./e2e/global-setup.ts",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  ...(process.env.CI ? { workers: 2 } : {}),
  timeout: 30_000,
  expect: { timeout: 5_000 },
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "retain-on-failure",
  },
  projects: [
    {
      name: "android-small",
      use: {
        viewport: { width: 360, height: 800 },
        deviceScaleFactor: 2,
        isMobile: true,
        hasTouch: true,
        userAgent: devices["Galaxy S9+"].userAgent,
      },
    },
    { name: "android-pixel7", use: { ...devices["Pixel 7"] } },
    { name: "desktop-chrome", use: { ...devices["Desktop Chrome"] } },
  ],
  // E2E_BASE_URL opts into an already-running local server or preview.
  ...(process.env.E2E_BASE_URL
    ? {}
    : {
        webServer: {
          command: devUI
            ? "pnpm --dir apps/web dev --hostname 127.0.0.1"
            : "pnpm --dir apps/web start --hostname 127.0.0.1",
          url: baseURL,
          reuseExistingServer: false,
          timeout: 60_000,
        },
      }),
});
