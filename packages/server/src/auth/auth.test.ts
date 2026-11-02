import { createHmac, randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { normalizePhone } from "./phone";
import { hasRecentOtp } from "./stepUp";
import {
  currentAuthContext,
  withAuthContext,
  type AuthContext,
} from "./context";
import { verifySmsHook } from "./sendSmsHook";
const now = new Date("2026-11-02T12:00:00Z");
const key = Buffer.alloc(32, 7);
const secret = `v1,whsec_${key.toString("base64")}`;
function signed(raw: string, timestamp = String(now.getTime() / 1000)) {
  const id = "hook-123";
  return new Headers({
    "webhook-id": id,
    "webhook-timestamp": timestamp,
    "webhook-signature": `v1,${createHmac("sha256", key).update(`${id}.${timestamp}.${raw}`).digest("base64")}`,
  });
}
describe("phone normalization", () => {
  it.each(["0241234567", "241234567", "233241234567", "+233 24 123 4567"])(
    "normalizes %s",
    (input) => expect(normalizePhone(input)).toBe("+233241234567"),
  );
  it.each(["+44241234567", "23324123456", "02412345678", "text0241234567"])(
    "rejects %s",
    (input) => expect(() => normalizePhone(input)).toThrow(),
  );
});
it("accepts only OTP proof inside the past ten minutes", () => {
  expect(
    hasRecentOtp(
      [{ method: "otp", timestamp: now.getTime() / 1000 - 599 }],
      now,
    ),
  ).toBe(true);
  for (const [method, offset] of [
    ["password", 0],
    ["otp", -1],
    ["otp", 600],
    ["otp", NaN],
  ] as const)
    expect(
      hasRecentOtp([{ method, timestamp: now.getTime() / 1000 - offset }], now),
    ).toBe(false);
});
it("keeps concurrent request context isolated and clears it after completion", async () => {
  const base = {
    sessionId: randomUUID(),
    amr: [],
    emailVerified: true,
    phoneVerified: false,
    appMetadata: {},
  };
  await Promise.all(
    ["a", "b"].map((userId) =>
      withAuthContext({ ...base, userId }, async () => {
        await Promise.resolve();
        expect(currentAuthContext(userId).userId).toBe(userId);
        expect(() => currentAuthContext(userId === "a" ? "b" : "a")).toThrow();
      }),
    ),
  );
  expect(() => currentAuthContext("a")).toThrow();
});
it("authenticates exact Standard Webhooks bytes and validates payload", () => {
  const raw = JSON.stringify({
    user: { id: randomUUID(), phone: "233241234567" },
    sms: { otp: "123456" },
  });
  expect(verifySmsHook(raw, signed(raw), secret, now)?.sms.otp).toBe("123456");
  expect(verifySmsHook(raw + " ", signed(raw), secret, now)).toBeNull();
  expect(
    verifySmsHook(
      raw,
      signed(raw, String(now.getTime() / 1000 - 301)),
      secret,
      now,
    ),
  ).toBeNull();
  expect(
    verifySmsHook(
      raw,
      signed(raw, String(now.getTime() / 1000 + 301)),
      secret,
      now,
    ),
  ).toBeNull();
  expect(verifySmsHook(raw, new Headers(), secret, now)).toBeNull();
  const invalid = JSON.stringify({
    user: { id: randomUUID(), phone: "233241234567" },
    sms: { otp: "bad" },
  });
  expect(verifySmsHook(invalid, signed(invalid), secret, now)).toBeNull();
});
it("accepts a valid signature during key rotation without accepting malformed signatures", () => {
  const raw = JSON.stringify({
    user: { id: randomUUID(), phone: "233241234567" },
    sms: { otp: "123456" },
  });
  const h = signed(raw);
  h.set("webhook-signature", `v2,garbage ${h.get("webhook-signature")}`);
  expect(
    verifySmsHook(
      raw,
      h,
      `v1,whsec_${Buffer.alloc(32, 8).toString("base64")}|${secret}`,
      now,
    ),
  ).not.toBeNull();
  h.set("webhook-signature", "v1,not-base64!");
  expect(verifySmsHook(raw, h, secret, now)).toBeNull();
});
