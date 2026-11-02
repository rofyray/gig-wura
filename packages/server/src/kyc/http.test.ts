import { expect, it, vi } from "vitest";
import { createKycWebhookHandler } from "./http";
import { KycSignatureError } from "./providers";
it("returns 401 and records only a signature failure without logging identity payload", async () => {
  const signatureFailure = vi.fn(async () => {}),
    log = vi.fn();
  const handler = createKycWebhookHandler({
    process: () => Promise.reject(new KycSignatureError()),
    signatureFailure,
    log,
  });
  const response = await handler(
    new Request("https://example.test/api/webhooks/smileid", {
      method: "POST",
      body: JSON.stringify({
        id_number: "GHA-123456789-0",
        image_links: { selfie_image: "https://private.test/selfie.jpg" },
      }),
    }),
  );
  expect(response.status).toBe(401);
  expect(signatureFailure).toHaveBeenCalledOnce();
  expect(log).not.toHaveBeenCalled();
});
it("returns 500 for processing failures so the provider retries; logs no exception data", async () => {
  const log = vi.fn();
  const handler = createKycWebhookHandler({
    process: () =>
      Promise.reject(
        new Error("GHA-123456789-0 https://private.test/photo.jpg"),
      ),
    signatureFailure: async () => {},
    log,
  });
  expect(
    (
      await handler(
        new Request("https://example.test", { method: "POST", body: "{}" }),
      )
    ).status,
  ).toBe(500);
  expect(log).toHaveBeenCalledWith("kyc.webhook_failed", {});
  expect(JSON.stringify(log.mock.calls)).not.toMatch(/GHA-|private\.test/);
});
it("bounds untrusted bodies before parsing or accessing the database", async () => {
  const process = vi.fn(() => Promise.resolve({ duplicate: false }));
  const handler = createKycWebhookHandler({
    process,
    signatureFailure: async () => {},
  });
  expect(
    (
      await handler(
        new Request("https://example.test", {
          method: "POST",
          body: "x".repeat(262145),
        }),
      )
    ).status,
  ).toBe(413);
  expect(process).not.toHaveBeenCalled();
});
it("acknowledges duplicate delivery and disables response caching", async () => {
  const handler = createKycWebhookHandler({
    process: () => Promise.resolve({ duplicate: true }),
    signatureFailure: async () => {},
  });
  const response = await handler(
    new Request("https://example.test", { method: "POST", body: "{}" }),
  );
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ status: "ok", duplicate: true });
  expect(response.headers.get("cache-control")).toBe("no-store");
});
it("requires current trusted moderation scope and active account status", async () => {
  const { moderationScopes } = await import("./access");
  expect(
    moderationScopes({ role: "admin", admin_scopes: ["moderation"] }, "active"),
  ).toEqual(["moderation"]);
  expect(() =>
    moderationScopes(
      { user_metadata: { role: "admin", admin_scopes: ["super"] } },
      "active",
    ),
  ).toThrow("FORBIDDEN");
  expect(() =>
    moderationScopes({ role: "admin", admin_scopes: ["support"] }, "active"),
  ).toThrow("FORBIDDEN");
  expect(() =>
    moderationScopes({ role: "admin", admin_scopes: ["super"] }, "suspended"),
  ).toThrow("FORBIDDEN");
});
it("rejects non-base64 Unicode Smile signatures with 401 and a signature audit", async () => {
  const { createSmileIdProvider } = await import("./providers");
  const driver = createSmileIdProvider({
    partnerId: "123",
    apiKey: "local-signature-test-key",
  });
  const signatureFailure = vi.fn(() => Promise.resolve());
  const handler = createKycWebhookHandler({
    process: async (headers, rawBody) => {
      await driver.parseWebhook({ headers, rawBody });
      return { duplicate: false };
    },
    signatureFailure,
  });
  for (const signature of [
    "é".repeat(44),
    "a".repeat(44),
    "A".repeat(43) + "!",
    "",
  ]) {
    const response = await handler(
      new Request("https://example.test", {
        method: "POST",
        headers: {
          "Response-Timestamp": new Date().toISOString(),
          "Response-Signature": signature,
        },
        body: "{}",
      }),
    );
    expect(response.status).toBe(401);
  }
  expect(signatureFailure).toHaveBeenCalledTimes(4);
});
