import { expect, it } from "vitest";
import { notificationPrefsSchema } from "./preferences";
import { mandatoryEmail } from "./outbox";
it("accepts only known per-type email and money-event SMS choices", () => {
  expect(
    notificationPrefsSchema.parse({
      email: { message_received: false },
      sms: { money_events: true },
    }),
  ).toMatchObject({ email: { message_received: false } });
  expect(() =>
    notificationPrefsSchema.parse({
      email: { invented: false },
      sms: { money_events: true },
    }),
  ).toThrow();
  expect(() =>
    notificationPrefsSchema.parse({ email: {}, sms: { money_events: "true" } }),
  ).toThrow();
});
it("keeps account notices and payout failures mandatory", () => {
  expect(mandatoryEmail("account_status")).toBe(true);
  expect(mandatoryEmail("payout_failed")).toBe(true);
  expect(mandatoryEmail("message_received")).toBe(false);
});
