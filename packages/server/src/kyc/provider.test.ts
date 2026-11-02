import { createHmac, randomUUID } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Server } from "node:http";
import { normaliseGhanaCard, maskGhanaCard, hashGhanaCard } from "./ghanaCard";
import {
  createMockProvider,
  createSmileIdProvider,
  mockResult,
  signMockResult,
  verifySmileSignature,
} from "./providers";
import { mapKycResult, nameMatch, parseProviderPayload } from "./results";
import { createSmileIdMock } from "../../../../e2e/mocks/smileid";
import type { KycSessionInput } from "./types";
const secret = "isolated-test-secret-".repeat(3);
const input: KycSessionInput = {
  verificationId: randomUUID(),
  userId: randomUUID(),
  idNumber: "GHA-123456780-0",
  givenNames: "Amina Fatou",
  lastName: "Clearwater",
  email: "amina@example.test",
  consentAt: new Date("2026-11-02T10:00:00Z"),
  callbackUrl: "https://gigwura.example/api/webhooks/smileid",
};
const servers: Server[] = [];
afterEach(async () => {
  for (const server of servers.splice(0))
    await new Promise<void>((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
  vi.restoreAllMocks();
});
async function mockServer(
  options: Parameters<typeof createSmileIdMock>[0] = {},
) {
  const server = createSmileIdMock(options);
  servers.push(server);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (!address || typeof address === "string")
    throw new Error("No mock address");
  return `http://127.0.0.1:${address.port}`;
}
describe("Ghana Card handling", () => {
  it("normalizes, masks and hashes without retaining the raw identifier", () => {
    expect(normaliseGhanaCard(" gha1234567800 ")).toBe(input.idNumber);
    expect(maskGhanaCard(input.idNumber)).toBe("GHA-*******80-0");
    expect(hashGhanaCard(input.idNumber, secret)).toBe(
      hashGhanaCard("gha1234567800", secret),
    );
    expect(hashGhanaCard(input.idNumber, secret)).toMatch(/^[0-9a-f]{64}$/);
    expect(hashGhanaCard(input.idNumber, secret)).not.toBe(
      hashGhanaCard(input.idNumber, secret + "x"),
    );
  });
  it.each([
    "",
    "1234567890",
    "GHA-123456789-00",
    "GHA-12345678X-0",
    "GHA/123456789/0",
  ])("rejects invalid input %s", (value) =>
    expect(() => normaliseGhanaCard(value)).toThrow("KYC_INVALID_CARD"),
  );
  it.each([
    ["Amina Fátou Clearwater", "Clearwater Amina Fatou", "Clearwater", "exact"],
    ["Amina Fatou Clearwater", "Amina Clearwater", "Clearwater", "partial"],
    ["Amina Fatou Clearwater", "Amina Fatou Other", "Other", "none"],
    ["", "", "", "none"],
  ])("matches normalized names", (a, p, s, expected) =>
    expect(nameMatch(a, p, s)).toBe(expected),
  );
});
it("implements all eight mock outcomes, including free retake and mismatch", async () => {
  const expected = [
    "verified",
    "failed",
    "failed",
    "failed",
    "manual_review",
    "failed",
    "pending",
    "manual_review",
  ];
  const driver = createMockProvider(secret);
  for (let digit = 0; digit < 8; digit++) {
    const sessionInput = {
      ...input,
      verificationId: randomUUID(),
      idNumber: `GHA-123456780-${digit}`,
    };
    expect(await driver.createSession(sessionInput)).toEqual({
      token: `mock_${sessionInput.verificationId}`,
      sdk: "mock",
    });
    const result = mockResult(sessionInput),
      rawBody = Buffer.from(
        JSON.stringify({
          ...result,
          image_links: { selfie_image: "https://private.test/selfie" },
        }),
      );
    const parsed = await driver.parseWebhook({
      rawBody,
      headers: new Headers({
        "x-mock-signature": signMockResult(rawBody, secret),
      }),
    });
    expect(JSON.stringify(parsed)).not.toContain("private.test");
    expect(mapKycResult(parsed, "Amina Fatou Clearwater").status).toBe(
      expected[digit],
    );
    if (digit === 5)
      expect(
        mapKycResult(parsed, "Amina Fatou Clearwater").checks.attempt_counted,
      ).toBe(false);
    expect(await driver.fetchResult?.(result.providerJobId)).toEqual(result);
  }
});
it("rejects unsigned and altered mock payloads", async () => {
  const driver = createMockProvider(secret),
    rawBody = Buffer.from(JSON.stringify(mockResult(input)));
  await expect(async () =>
    driver.parseWebhook({ rawBody, headers: new Headers() }),
  ).rejects.toThrow("Invalid verification signature");
  await expect(async () =>
    driver.parseWebhook({
      rawBody: Buffer.from(rawBody.toString() + " "),
      headers: new Headers({
        "x-mock-signature": signMockResult(rawBody, secret),
      }),
    }),
  ).rejects.toThrow("Invalid verification signature");
});
it("checks the documented raw timestamp signature, freshness and malformed time", () => {
  const now = Date.now(),
    timestamp = new Date(now).toISOString();
  const signature = createHmac("sha256", secret)
    .update(timestamp + "123sid_request")
    .digest("base64");
  const headers = new Headers({
    "Response-Timestamp": timestamp,
    "Response-Signature": signature,
  });
  expect(verifySmileSignature(headers, secret, "123", now)).toBe(true);
  expect(verifySmileSignature(headers, secret, "123", now + 300001)).toBe(
    false,
  );
  expect(verifySmileSignature(headers, secret, "123", now - 300001)).toBe(
    false,
  );
  expect(verifySmileSignature(headers, secret + "x", "123", now)).toBe(false);
  headers.set("Response-Timestamp", "bad");
  expect(verifySmileSignature(headers, secret, "123", now)).toBe(false);
});
it.each([
  ["clear", null, null, "verified"],
  ["block", "face_verification_failed", null, "failed"],
  ["block", "identifier_not_found", null, "failed"],
  ["block", "spoof_detected", null, "failed"],
  ["attention", "medium_risk", null, "manual_review"],
  [
    "error",
    "image_unavailable_or_invalid",
    "Error: selfie image(s) are unusable",
    "failed",
  ],
  [
    "error",
    "image_unavailable_or_invalid",
    "Error: ID authority photo not available.",
    "manual_review",
  ],
  ["error", "service_unavailable", null, "pending"],
  ["error", "internal_error", null, "pending"],
])(
  "projects sandbox scenario %s / %s safely",
  (status, reason, message, expected) => {
    const parsed = parseProviderPayload({
      product: "biometric_kyc",
      status,
      reason,
      message,
      partner_params: {
        job_ref: input.verificationId,
        job_id: "job_01234567890123456789012345",
      },
      id_fields: {
        full_name: "Amina Fatou Clearwater",
        id_number: input.idNumber,
        photo_url: "https://private.test/card.jpg",
        document_link: "https://private.test/card.pdf",
      },
      image_links: { selfie_image: "https://private.test/selfie.jpg" },
      kyc_receipt: "https://private.test/receipt.pdf",
    });
    expect(mapKycResult(parsed, "Amina Fatou Clearwater").status).toBe(
      expected,
    );
    expect(JSON.stringify(parsed)).not.toMatch(
      /private\.test|GHA-|photo_url|image_links|receipt/,
    );
  },
);
it("binds identity, consent and callback in multipart token request", async () => {
  let captured: FormData | undefined;
  const baseUrl = await mockServer({
    onToken: (form) => {
      captured = form;
    },
  });
  const driver = createSmileIdProvider({
    partnerId: "123",
    apiKey: secret,
    baseUrl,
  });
  expect(await driver.createSession(input)).toEqual({
    token: "local-smileid-session",
    sdk: "smileid-web",
  });
  expect(captured?.get("product")).toBe("biometric_kyc");
  expect(JSON.parse(captured?.get("partner_params") as string)).toEqual({
    job_ref: input.verificationId,
  });
  expect(JSON.parse(captured?.get("payload") as string)).toMatchObject({
    id_number: input.idNumber,
    country: "GH",
    id_type: "GHANA_CARD",
    consent: { granted: true, granted_at: input.consentAt.toISOString() },
  });
});
it.each([
  [402, "KYC_PROVIDER_UNAVAILABLE"],
  [422, "VALIDATION"],
  [429, "RATE_LIMITED"],
  [503, "KYC_PROVIDER_UNAVAILABLE"],
])("maps provider HTTP %s without leaking payloads", async (status, code) => {
  const unavailable = vi.fn(async () => {}),
    baseUrl = await mockServer({ tokenStatus: Number(status) });
  const driver = createSmileIdProvider({
    partnerId: "123",
    apiKey: secret,
    baseUrl,
    onUnavailable: unavailable,
  });
  await expect(driver.createSession(input)).rejects.toThrow(String(code));
  if (status === 402) expect(unavailable).toHaveBeenCalledWith("wallet");
});
it("poll requests a callback replay instead of inventing identity from status", async () => {
  const replay = vi.fn(),
    baseUrl = await mockServer({
      verificationStatus: "clear",
      onReplay: replay,
    });
  const driver = createSmileIdProvider({
    partnerId: "123",
    apiKey: secret,
    baseUrl,
  });
  const job = "job_01234567890123456789012345";
  expect(await driver.fetchResult?.(job)).toBeNull();
  expect(replay).toHaveBeenCalledWith(job);
});
