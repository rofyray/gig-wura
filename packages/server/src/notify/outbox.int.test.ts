import { renderNotification } from "./templates";
import { randomUUID, createHmac } from "node:crypto";
import { afterAll, beforeAll, expect, it } from "vitest";
import { eq, inArray } from "drizzle-orm";
import {
  createDatabase,
  notificationOutbox,
  notifications,
  smsLog,
  users,
} from "@gigwura/db";
import { localClients } from "../../../../supabase/tests/rls/harness";
import { consoleEmail, consoleSms } from "./adapters";
import { drainOutbox, notify } from "./outbox";
const url = process.env.DATABASE_URL!;
if (!url || !["localhost", "127.0.0.1"].includes(new URL(url).hostname))
  throw new Error("Local database required");
const { db, close } = createDatabase(url);
const clients = localClients();
let userId: string;
const phone = "+233241234567";
const pepper = "local-test-pepper-32-characters-long";
const phoneHash = createHmac("sha256", pepper).update(phone).digest("hex");
const marker = randomUUID();
const now = new Date("2001-01-01T12:00:00Z");
const lines: string[] = [];
const options = {
  db,
  clock: { now: () => now },
  adapters: {
    email: consoleEmail((line) => lines.push(line)),
    sms: consoleSms((line) => lines.push(line)),
  },
  hashPepper: pepper,
};
beforeAll(async () => {
  userId = (await clients.actor()).id;
  await db
    .update(users)
    .set({
      phoneE164: phone,
      notificationPrefs: { sms: { money_events: true } },
    })
    .where(eq(users.id, userId));
});
afterAll(async () => {
  if (userId) {
    await db
      .delete(notificationOutbox)
      .where(eq(notificationOutbox.userId, userId));
    await db.delete(notifications).where(eq(notifications.userId, userId));
    await db.delete(smsLog).where(inArray(smsLog.toHash, [phoneHash, marker]));
    await clients.admin.auth.admin.deleteUser(userId);
  }
  await close();
});

it("rolls back in-app and outbox rows with the enclosing transaction", async () => {
  const rollback = new Error("rollback");
  await expect(
    db.transaction(async (tx) => {
      await notify(
        tx,
        userId,
        "milestone_funded",
        { amount: "50", title: "Test" },
        { email: true, sms: true },
      );
      expect(
        await tx
          .select()
          .from(notificationOutbox)
          .where(eq(notificationOutbox.userId, userId)),
      ).toHaveLength(2);
      throw rollback;
    }),
  ).rejects.toBe(rollback);
  expect(
    await db
      .select()
      .from(notifications)
      .where(eq(notifications.userId, userId)),
  ).toHaveLength(0);
  expect(
    await db
      .select()
      .from(notificationOutbox)
      .where(eq(notificationOutbox.userId, userId)),
  ).toHaveLength(0);
});

it("does not enqueue non-money SMS or email the user has opted out of", async () => {
  await db
    .update(users)
    .set({
      notificationPrefs: {
        email: { message_received: false },
        sms: { money_events: true },
      },
    })
    .where(eq(users.id, userId));
  await db.transaction((tx) =>
    notify(
      tx,
      userId,
      "message_received",
      { name: "Test" },
      { email: true, sms: true },
    ),
  );
  expect(
    await db
      .select()
      .from(notificationOutbox)
      .where(eq(notificationOutbox.userId, userId)),
  ).toHaveLength(0);
});

it("uses the canonical dispute state and tolerates malformed preference JSON", async () => {
  const rollback = new Error("rollback");
  await expect(
    db.transaction(async (tx) => {
      await notify(
        tx,
        userId,
        "dispute_update",
        { state: "decided" },
        { sms: true, email: false },
      );
      expect(
        await tx
          .select()
          .from(notificationOutbox)
          .where(eq(notificationOutbox.userId, userId)),
      ).toHaveLength(1);
      await tx
        .update(users)
        .set({ notificationPrefs: "invalid preferences" })
        .where(eq(users.id, userId));
      await notify(
        tx,
        userId,
        "milestone_funded",
        {},
        { sms: true, email: false },
      );
      expect(
        await tx
          .select()
          .from(notificationOutbox)
          .where(eq(notificationOutbox.userId, userId)),
      ).toHaveLength(1);
      throw rollback;
    }),
  ).rejects.toBe(rollback);
});

it("concurrent drainers send a test email once and redact its recipient", async () => {
  const [row] = await db
    .insert(notificationOutbox)
    .values({ userId, channel: "email", template: "test", sendAfter: now })
    .returning();
  const results = await Promise.all([
    drainOutbox(options),
    drainOutbox(options),
  ]);
  expect(results.reduce((total, r) => total + r.sent, 0)).toBe(1);
  expect(lines.filter((line) => line.includes(row!.id))).toHaveLength(1);
  expect(lines.join()).not.toContain("@example.test");
});

it("enforces the global SMS cap across concurrent workers and stores only a phone hash", async () => {
  // Seed 299 reservations; platform defaults permit 300 per UTC day.
  await db.insert(smsLog).values(
    Array.from({ length: 299 }, () => ({
      toHash: marker,
      template: "test",
      provider: "console",
      status: "sent",
      createdAt: now,
    })),
  );
  const rows = await db
    .insert(notificationOutbox)
    .values(
      Array.from({ length: 2 }, () => ({
        userId,
        channel: "sms" as const,
        template: "milestone_funded",
        sendAfter: now,
      })),
    )
    .returning();
  const smsOptions = {
    ...options,
    templates: new Map([
      ["milestone_funded", () => ({ subject: "Test", text: "Test message" })],
    ]),
  };
  const results = await Promise.all([
    drainOutbox(smsOptions),
    drainOutbox(smsOptions),
  ]);
  expect(results.reduce((total, r) => total + r.sent, 0)).toBe(1);
  expect(results.reduce((total, r) => total + r.skipped, 0)).toBe(1);
  const sent = await db
    .select()
    .from(smsLog)
    .where(eq(smsLog.toHash, phoneHash));
  expect(sent).toHaveLength(1);
  expect(JSON.stringify(sent)).not.toContain(phone);
  expect(lines.join()).not.toContain(phone);
  const pending = await db
    .select()
    .from(notificationOutbox)
    .where(
      inArray(
        notificationOutbox.id,
        rows.map((r) => r.id),
      ),
    );
  expect(pending.filter((r) => r.status === "skipped")).toHaveLength(1);
});

it("rechecks preferences immediately before delivery", async () => {
  const [row] = await db
    .insert(notificationOutbox)
    .values({ userId, channel: "email", template: "test", sendAfter: now })
    .returning();
  await db
    .update(users)
    .set({ notificationPrefs: { email: { test: false } } })
    .where(eq(users.id, userId));
  expect((await drainOutbox(options)).skipped).toBe(1);
  expect(lines.some((line) => line.includes(row!.id))).toBe(false);
});

it("mandatory email preferences cannot disable account and payout-failure notices", async () => {
  const rollback = new Error("rollback");
  await expect(
    db.transaction(async (tx) => {
      await tx
        .update(users)
        .set({
          notificationPrefs: {
            email: { account_status: false, payout_failed: false },
            sms: { money_events: true },
          },
        })
        .where(eq(users.id, userId));
      await notify(tx, userId, "account_status", {
        state: "export_ready",
        requestId: marker,
      });
      await notify(tx, userId, "payout_failed", {}, { sms: true });
      const rows = await tx
        .select()
        .from(notificationOutbox)
        .where(eq(notificationOutbox.userId, userId));
      expect(
        rows
          .filter((r) => r.status === "pending")
          .map((r) => [r.template, r.channel]),
      ).toEqual(
        expect.arrayContaining([
          ["account_status", "email"],
          ["payout_failed", "email"],
          ["payout_failed", "sms"],
        ]),
      );
      const [notice] = await tx
        .select()
        .from(notifications)
        .where(eq(notifications.href, `/settings/privacy?requestId=${marker}`));
      expect(notice?.params).toMatchObject({
        status: "export_ready",
        requestId: marker,
      });
      throw rollback;
    }),
  ).rejects.toBe(rollback);
});
it("recovers abandoned claims and retries failures at 5m, 30m, 2h before terminal failure", async () => {
  const [row] = await db
    .insert(notificationOutbox)
    .values({
      userId,
      channel: "email",
      template: "recover",
      status: "sending",
      lockedAt: new Date(now.getTime() - 660000),
      sendAfter: now,
    })
    .returning();
  const retryClock = { value: new Date(now) };
  const failures = {
    ...options,
    clock: { now: () => retryClock.value },
    adapters: {
      ...options.adapters,
      email: {
        name: "console" as const,
        send() {
          return Promise.reject(new Error("provider failed"));
        },
      },
    },
    templates: new Map([
      ["recover", () => ({ subject: "Recover", text: "Retry" })],
    ]),
  };
  for (const [index, delay] of [300000, 1800000, 7200000].entries()) {
    expect((await drainOutbox(failures)).retried).toBe(1);
    const [pending] = await db
      .select()
      .from(notificationOutbox)
      .where(eq(notificationOutbox.id, row!.id));
    expect(pending?.attempts).toBe(index + 1);
    expect(pending?.sendAfter.getTime()).toBe(
      retryClock.value.getTime() + delay,
    );
    retryClock.value = pending!.sendAfter;
  }
  expect((await drainOutbox(failures)).failed).toBe(1);
  const [failed] = await db
    .select()
    .from(notificationOutbox)
    .where(eq(notificationOutbox.id, row!.id));
  expect(failed).toMatchObject({
    status: "failed",
    attempts: 4,
    lastError: "delivery_failed",
  });
});

it("delivers email independently when the same notification's SMS template is invalid", async () => {
  await db
    .update(users)
    .set({ notificationPrefs: { sms: { money_events: true } } })
    .where(eq(users.id, userId));
  const queued = await db
    .insert(notificationOutbox)
    .values(
      (["email", "sms"] as const).map((channel) => ({
        userId,
        channel,
        template: "milestone_funded",
        params: { title: "Fix `SUM`", amount: "10" },
        sendAfter: now,
      })),
    )
    .returning();
  const emailTexts: string[] = [];
  const result = await drainOutbox({
    ...options,
    adapters: {
      ...options.adapters,
      email: {
        name: "console",
        send(message) {
          emailTexts.push(message.text);
          return Promise.resolve();
        },
      },
    },
    templates: new Map([
      [
        "milestone_funded",
        (params, channel) =>
          renderNotification(
            "milestone_funded",
            params,
            (key, values) =>
              key === "notif.milestone_funded.body"
                ? String(values.title)
                : key === "sms.paymentReceived"
                  ? "Invalid `SMS`"
                  : "GigWura",
            "https://gigwura.test",
            channel,
          ),
      ],
    ]),
  });
  expect(result.sent).toBe(1);
  expect(result.retried).toBe(1);
  expect(emailTexts).toHaveLength(1);
  expect(emailTexts[0]).toContain("Fix `SUM`");
  const persisted = await db
    .select()
    .from(notificationOutbox)
    .where(
      inArray(
        notificationOutbox.id,
        queued.map((row) => row.id),
      ),
    );
  expect(persisted.find((row) => row.channel === "email")?.status).toBe("sent");
  expect(persisted.find((row) => row.channel === "sms")?.status).toBe(
    "pending",
  );
});
