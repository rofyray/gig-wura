import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { and, eq, gte, sql } from "drizzle-orm";
import { z } from "zod";
import {
  getDatabase,
  platformConfig,
  smsLog,
  type Database,
} from "@gigwura/db";
import { hashIdentifier } from "../crypto";
import { configuredAdapters, type SmsAdapter } from "../notify/adapters";
import { normalizePhone } from "./phone";
const payloadSchema = z.object({
  user: z.object({ id: z.uuid(), phone: z.string() }),
  sms: z.object({ otp: z.string().regex(/^\d{6}$/) }),
});
/** Standard Webhooks v1: authenticate bytes, timestamp and event id before JSON parsing. */
export function verifySmsHook(
  raw: string,
  headers: Headers,
  secret: string,
  now = new Date(),
) {
  const id = headers.get("webhook-id"),
    timestamp = headers.get("webhook-timestamp"),
    signature = headers.get("webhook-signature");
  if (
    !id ||
    id.length > 200 ||
    !timestamp ||
    !/^\d+$/.test(timestamp) ||
    !signature ||
    Math.abs(now.getTime() / 1000 - Number(timestamp)) > 300
  )
    return null;
  const valid = secret.split("|").some((value) => {
    const encoded = value.replace(/^v1,whsec_/, "").replace(/^whsec_/, "");
    if (!/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)) return false;
    const key = Buffer.from(encoded, "base64");
    if (key.length < 32) return false;
    const expected = createHmac("sha256", key)
      .update(`${id}.${timestamp}.${raw}`)
      .digest();
    return signature.split(" ").some((part) => {
      const [version, sig] = part.split(",");
      if (version !== "v1" || !sig || !/^[A-Za-z0-9+/]+={0,2}$/.test(sig))
        return false;
      const actual = Buffer.from(sig, "base64");
      return (
        actual.length === expected.length && timingSafeEqual(actual, expected)
      );
    });
  });
  if (!valid) return null;
  try {
    return { id, ...payloadSchema.parse(JSON.parse(raw)) };
  } catch {
    return null;
  }
}
export function createSmsHook(options: {
  db?: Database;
  adapter?: SmsAdapter;
  secret: string;
  pepper?: string;
  render: (code: string) => string;
  now?: () => Date;
}) {
  return async (request: Request) => {
    if (!options.secret)
      return Response.json(
        { error: { http_code: 503, message: "auth.otp.unavailable" } },
        { status: 503 },
      );
    const raw = await request.text();
    if (Buffer.byteLength(raw) > 65536)
      return new Response(null, { status: 413 });
    const now = options.now?.() ?? new Date();
    const event = verifySmsHook(raw, request.headers, options.secret, now);
    if (!event) return new Response(null, { status: 401 });
    let phone: string;
    try {
      phone = normalizePhone(event.user.phone);
    } catch {
      return Response.json(
        { error: { http_code: 400, message: "errors.validation" } },
        { status: 400 },
      );
    }
    const db = options.db ?? getDatabase();
    const adapter = options.adapter ?? configuredAdapters().sms;
    const toHash = hashIdentifier(phone, options.pepper);
    const hash = hashIdentifier(`sms-hook:${event.id}`, options.pepper);
    const id = `${hash.slice(0, 8)}-${hash.slice(8, 12)}-${hash.slice(12, 16)}-${hash.slice(16, 20)}-${hash.slice(20, 32)}`;
    const reservation = await db.transaction(async (tx) => {
      // Shared with notification outbox: a single global cap across both producers.
      await tx.execute(sql`select pg_advisory_xact_lock(718294661)`);
      const [existing] = await tx
        .select()
        .from(smsLog)
        .where(eq(smsLog.id, id));
      if (existing)
        return existing.status === "sent" ? "duplicate" : "uncertain";
      const [config] = await tx
        .select({ limits: platformConfig.limits })
        .from(platformConfig)
        .where(eq(platformConfig.id, 1));
      const cap = z
        .object({ sms_daily_cap: z.number().int().nonnegative() })
        .parse(config?.limits).sms_daily_cap;
      const day = new Date(now);
      day.setUTCHours(0, 0, 0, 0);
      const [counts] = await tx
        .select({
          day: sql<number>`count(*)::int`,
          ten: sql<number>`count(*) filter(where ${smsLog.createdAt} >= ${new Date(now.getTime() - 600000)} and ${smsLog.toHash}=${toHash} and ${smsLog.template}='otp')::int`,
          phone: sql<number>`count(*) filter(where ${smsLog.toHash}=${toHash} and ${smsLog.template}='otp')::int`,
        })
        .from(smsLog)
        .where(gte(smsLog.createdAt, new Date(now.getTime() - 86400000)));
      const [global] = await tx
        .select({ count: sql<number>`count(*)::int` })
        .from(smsLog)
        .where(gte(smsLog.createdAt, day));
      if ((counts?.ten ?? 0) >= 3 || (counts?.phone ?? 0) >= 10)
        return "limited";
      if ((global?.count ?? 0) >= cap) return "capped";
      // Rolling counts enforce hard ceilings; token buckets also throttle bursts.
      const [limit] = await tx.execute<{ allowed: boolean }>(
        sql`select public.consume_rate_limit(${`otp:${toHash}:10m`},3,${3 / 600}) and public.consume_rate_limit(${`otp:${toHash}:1d`},10,${10 / 86400}) as allowed`,
      );
      if (!limit?.allowed) return "limited";
      await tx
        .insert(smsLog)
        .values({
          id,
          toHash,
          template: "otp",
          provider: adapter.name,
          status: "reserved",
          createdAt: now,
        });
      return "send";
    });
    if (reservation === "duplicate") return Response.json({});
    if (reservation !== "send")
      return Response.json(
        {
          error: {
            http_code: reservation === "limited" ? 429 : 503,
            message:
              reservation === "limited"
                ? "auth.otp.tooMany"
                : "auth.otp.unavailable",
          },
        },
        { status: reservation === "limited" ? 429 : 503 },
      );
    try {
      await adapter.send({
        to: phone,
        text: options.render(event.sms.otp),
        idempotencyKey: id,
      });
      await db
        .update(smsLog)
        .set({ status: "sent" })
        .where(and(eq(smsLog.id, id), eq(smsLog.status, "reserved")));
      return Response.json({});
    } catch {
      await db
        .update(smsLog)
        .set({ status: "uncertain" })
        .where(eq(smsLog.id, id));
      return Response.json(
        { error: { http_code: 503, message: "auth.otp.unavailable" } },
        { status: 503 },
      );
    }
  };
}
