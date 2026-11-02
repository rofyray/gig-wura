import { createHmac, randomUUID } from "node:crypto";
import { afterAll, expect, it, vi } from "vitest";
import { eq, sql } from "drizzle-orm";
import { createDatabase, smsLog } from "@gigwura/db";
import { hashIdentifier } from "../crypto";
import { createSmsHook } from "./sendSmsHook";
const url = process.env.DATABASE_URL;
if (!url || !["127.0.0.1", "localhost"].includes(new URL(url).hostname))
  throw new Error("Local SMS tests only");
const connection = createDatabase(url);
const key = Buffer.alloc(32, 4);
const secret = `v1,whsec_${key.toString("base64")}`;
const phone = `+23324${String(Math.floor(Math.random() * 1e7)).padStart(7, "0")}`;
const toHash = hashIdentifier(phone);
const sent = vi.fn(() => Promise.resolve());
const id = randomUUID();
const handler = createSmsHook({
  db: connection.db,
  secret,
  adapter: { name: "console", send: sent },
  render: (code) => `Test ${code}`,
});
function request(eventId = randomUUID()) {
  const raw = JSON.stringify({ user: { id, phone }, sms: { otp: "123456" } });
  const timestamp = String(Math.floor(Date.now() / 1000));
  return new Request("http://localhost/api/hooks/send-sms", {
    method: "POST",
    body: raw,
    headers: {
      "webhook-id": eventId,
      "webhook-timestamp": timestamp,
      "webhook-signature": `v1,${createHmac("sha256", key).update(`${eventId}.${timestamp}.${raw}`).digest("base64")}`,
    },
  });
}
afterAll(async () => {
  await connection.db.delete(smsLog).where(eq(smsLog.toHash, toHash));
  await connection.db.execute(
    sql`delete from public.rate_limits where key like ${`otp:${toHash}:%`}`,
  );
  await connection.close();
});
it("refuses unauthenticated hook payloads without sending", async () => {
  expect(
    (
      await handler(
        new Request("http://localhost", { method: "POST", body: "{}" }),
      )
    ).status,
  ).toBe(401);
  expect(sent).not.toHaveBeenCalled();
});
it("serializes concurrent requests to the hard three-per-ten-minute limit and deduplicates replay", async () => {
  const firstId = randomUUID();
  expect((await handler(request(firstId))).status).toBe(200);
  expect((await handler(request(firstId))).status).toBe(200);
  expect(sent).toHaveBeenCalledTimes(1);
  const responses = await Promise.all(
    Array.from({ length: 5 }, () => handler(request())),
  );
  expect(responses.filter((r) => r.status === 200)).toHaveLength(2);
  expect(responses.filter((r) => r.status === 429)).toHaveLength(3);
  expect(sent).toHaveBeenCalledTimes(3);
  const rows = await connection.db
    .select()
    .from(smsLog)
    .where(eq(smsLog.toHash, toHash));
  expect(rows).toHaveLength(3);
  expect(JSON.stringify(rows)).not.toContain(phone);
  expect(JSON.stringify(rows)).not.toContain("123456");
  expect(rows.every((r) => r.status === "sent")).toBe(true);
});
