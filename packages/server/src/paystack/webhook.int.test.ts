import { createHmac, randomUUID } from "node:crypto";
import { afterAll, expect, it, vi } from "vitest";
import { eq, like } from "drizzle-orm";
import { createDatabase, webhookEvents, safetyEvents } from "@gigwura/db";
import { processPaystackWebhook } from "./webhook";
const url = process.env.DATABASE_URL!;
if (!["localhost", "127.0.0.1"].includes(new URL(url).hostname))
  throw new Error("Local database required");
const { db, close } = createDatabase(url),
  prefix = randomUUID(),
  secret = "sk_test_gigwura_webhook_fixture";
afterAll(async () => {
  await db
    .delete(webhookEvents)
    .where(like(webhookEvents.dedupeKey, `%${prefix}%`));
  await close();
});
function request(ref: string, valid = true, type = "charge.success") {
  const raw = JSON.stringify({
    event: type,
    data: { reference: `${prefix}-${ref}`, status: "success" },
  });
  return new Request("http://localhost/api/webhooks/paystack", {
    method: "POST",
    headers: {
      "x-paystack-signature": valid
        ? createHmac("sha512", secret).update(raw).digest("hex")
        : "invalid",
    },
    body: raw,
  });
}
it("deduplicates overlapping signed webhooks after committing dispatch", async () => {
  const dispatch = vi.fn(() => Promise.resolve());
  const results = await Promise.all([
    processPaystackWebhook(request("same"), { db, secret, dispatch }),
    processPaystackWebhook(request("same"), { db, secret, dispatch }),
  ]);
  expect(results.map((r) => r.status)).toEqual([200, 200]);
  expect(dispatch).toHaveBeenCalledOnce();
});
it("failed dispatch is retried rather than skipped, then acknowledged once", async () => {
  const dispatch = vi
    .fn()
    .mockRejectedValueOnce(new Error("private provider error"))
    .mockResolvedValue(undefined);
  expect(
    (await processPaystackWebhook(request("retry"), { db, secret, dispatch }))
      .status,
  ).toBe(500);
  expect(
    (await processPaystackWebhook(request("retry"), { db, secret, dispatch }))
      .status,
  ).toBe(200);
  expect(
    (await processPaystackWebhook(request("retry"), { db, secret, dispatch }))
      .status,
  ).toBe(200);
  expect(dispatch).toHaveBeenCalledTimes(2);
});
it("invalid signature returns 401 without dispatch and unknown signed events return 200", async () => {
  const dispatch = vi.fn(() => Promise.resolve());
  const before = await db
    .select({ id: safetyEvents.id })
    .from(safetyEvents)
    .where(eq(safetyEvents.type, "webhook_signature_failed"));
  expect(
    (
      await processPaystackWebhook(request("invalid", false), {
        db,
        secret,
        dispatch,
      })
    ).status,
  ).toBe(401);
  expect(dispatch).not.toHaveBeenCalled();
  const after = await db
    .select({ id: safetyEvents.id })
    .from(safetyEvents)
    .where(eq(safetyEvents.type, "webhook_signature_failed"));
  const prior = new Set(before.map((r) => r.id));
  const created = after.filter((r) => !prior.has(r.id));
  expect(created.length).toBeGreaterThanOrEqual(1);
  expect(
    (
      await processPaystackWebhook(request("unknown", true, "unknown.event"), {
        db,
        secret,
      })
    ).status,
  ).toBe(200);
});
