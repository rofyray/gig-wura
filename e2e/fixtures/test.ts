import { test as base, expect } from "@playwright/test";

export const test = base.extend<{ slowNetwork: void }>({
  slowNetwork: [
    async ({ page }, use, testInfo) => {
      if (!testInfo.tags.includes("@slow-network")) {
        await use();
        return;
      }
      const session = await page.context().newCDPSession(page);
      await session.send("Network.enable");
      await session.send("Network.emulateNetworkConditions", {
        offline: false,
        latency: 562.5,
        downloadThroughput: 180_000,
        uploadThroughput: 84_375,
      });
      await session.send("Emulation.setCPUThrottlingRate", { rate: 4 });
      try {
        await use();
      } finally {
        await session.detach();
      }
    },
    { auto: true },
  ],
});

export { expect };
