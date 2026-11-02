import { getDatabase, users } from "@gigwura/db";
import { eq, sql } from "drizzle-orm";
import { createClient } from "@/lib/supabase/server";
import { uploadInput, uploadRule } from "@/lib/upload/rules";

const responseHeaders = { "Cache-Control": "private, no-store" };
function fail(errorKey: string, status: number, params?: { maxMb: number }) {
  return Response.json(
    { ok: false, errorKey, ...(params ? { params } : {}) },
    { status, headers: responseHeaders },
  );
}
export async function POST(request: Request) {
  if (
    request.headers.get("origin") !==
    `${new URL(request.url).protocol}//${request.headers.get("host")}`
  )
    return fail("errors.forbidden", 403);
  if (Number(request.headers.get("content-length") ?? 0) > 8192)
    return fail("errors.validation", 413);
  let body: unknown;
  try {
    const reader = request.body?.getReader();
    if (!reader) return fail("errors.validation", 400);
    const chunks: Uint8Array[] = [];
    let size = 0;
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > 8192) {
          await reader.cancel();
          return fail("errors.validation", 413);
        }
        chunks.push(value);
      }
    } finally {
      reader.releaseLock();
    }
    body = JSON.parse(Buffer.concat(chunks).toString("utf8")) as unknown;
  } catch {
    return fail("errors.validation", 400);
  }
  const parsed = uploadInput.safeParse(body);
  if (!parsed.success) return fail("errors.validation", 400);
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return fail("errors.sessionExpired", 401);
  const [user] = await getDatabase()
    .select({ status: users.status })
    .from(users)
    .where(eq(users.id, data.user.id));
  if (user?.status !== "active") return fail("errors.suspended", 403);
  const rule = uploadRule(parsed.data, data.user.id, crypto.randomUUID());
  if ("errorKey" in rule)
    return fail(
      rule.errorKey,
      400,
      "maxMb" in rule ? { maxMb: rule.maxMb } : undefined,
    );
  const [rate] = await getDatabase().execute<{ allowed: boolean }>(
    sql`select public.consume_rate_limit(${`upload:${data.user.id}`},40,0.2) as allowed`,
  );
  if (!rate?.allowed) return fail("errors.rateLimited", 429);
  // Sign with the user's session: Storage RLS verifies ownership/participation.
  // Bucket MIME/size controls remain authoritative on the actual upload bytes.
  const signed = await supabase.storage
    .from(parsed.data.bucket)
    .createSignedUploadUrl(rule.path, { upsert: rule.upsert });
  if (signed.error || !signed.data) return fail("errors.forbidden", 403);
  return Response.json(
    { ok: true, bucket: parsed.data.bucket, ...signed.data },
    { headers: responseHeaders },
  );
}
