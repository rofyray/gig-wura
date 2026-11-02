import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { platformConfigSchema } from "./config";
import { messageInputSchema } from "./messaging";

const seed = readFileSync(
  new URL("../../../../supabase/seed.sql", import.meta.url),
  "utf8",
);
const configLine = seed.slice(
  seed.indexOf("insert into public.platform_config"),
  seed.indexOf("insert into public.ledger_accounts"),
);
const objects = [...configLine.matchAll(/'({[^']+})'/g)].map(
  (m) => JSON.parse(m[1]!) as unknown,
);
const input = {
  platformFeeBps: 1000,
  processingFeeBps: 195,
  timers: objects[0],
  limits: objects[1],
  flags: objects[2],
};
test("seed config is valid; zero budgets remain a supported kill switch", () => {
  const config = platformConfigSchema.parse(input);
  expect(
    platformConfigSchema.parse({
      ...config,
      limits: { ...config.limits, sms_daily_cap: 0 },
    }).limits.sms_daily_cap,
  ).toBe(0);
  expect(() =>
    platformConfigSchema.parse({
      ...config,
      timers: { ...config.timers, clearance_days: 0 },
    }),
  ).toThrow();
  expect(() =>
    platformConfigSchema.parse({
      ...config,
      limits: {
        ...config.limits,
        min_milestone_pesewas: config.limits.max_milestone_pesewas + 1,
      },
    }),
  ).toThrow();
});
test("message boundary trims text and rejects client-controlled status and unsafe storage paths", () => {
  const message = {
    conversationId: "00000000-0000-4000-8000-000000000001",
    body: "  Hello  ",
  };
  expect(messageInputSchema.parse(message)).toEqual({
    ...message,
    body: "Hello",
    attachments: [],
  });
  expect(() =>
    messageInputSchema.parse({ ...message, type: "system" }),
  ).toThrow();
  expect(() => messageInputSchema.parse({ ...message, body: "  " })).toThrow();
  expect(() =>
    messageInputSchema.parse({
      ...message,
      attachments: [
        {
          path: "../secret",
          name: "file.pdf",
          size: 1,
          mime: "application/pdf",
        },
      ],
    }),
  ).toThrow();
});
