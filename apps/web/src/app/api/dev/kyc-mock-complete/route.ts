import { and, eq } from "drizzle-orm";
import { getDatabase, kycVerifications } from "@gigwura/db";
import { z } from "zod";
import { hashGhanaCard } from "@gigwura/server/kyc/ghanaCard";
import { mockResult, signMockResult } from "@gigwura/server/kyc/providers";
import { readBoundedBody, handleKycWebhook } from "@gigwura/server/kyc/http";
import { startVerificationSchema } from "@gigwura/server/kyc/service";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export async function POST(request: Request) {
  if (
    (process.env.NODE_ENV === "production" &&
      process.env.NEXT_PUBLIC_DEMO_MODE !== "true") ||
    process.env.KYC_PROVIDER !== "mock"
  )
    return new Response(null, { status: 404 });
  // Same-origin authenticated explicit demo simulation. Never trust a client verdict.
  if (
    request.headers.get("origin") !==
    `${new URL(request.url).protocol}//${request.headers.get("host")}`
  )
    return new Response(null, { status: 403 });
  const { data, error } = await (await createClient()).auth.getUser();
  if (error || !data.user) return new Response(null, { status: 401 });
  try {
    const input = z
      .strictObject({
        verificationId: z.uuid(),
        ...startVerificationSchema.shape,
      })
      .parse(
        JSON.parse((await readBoundedBody(request, 4096)).toString("utf8")),
      );
    const [row] = await getDatabase()
      .select()
      .from(kycVerifications)
      .where(
        and(
          eq(kycVerifications.id, input.verificationId),
          eq(kycVerifications.userId, data.user.id),
        ),
      );
    if (
      !row ||
      row.provider !== "mock" ||
      row.idNumberHash !== hashGhanaCard(input.idNumber)
    )
      return new Response(null, { status: 403 });
    const raw = Buffer.from(JSON.stringify(mockResult(input)));
    await new Promise((resolve) => setTimeout(resolve, 2000));
    // Invoke the same signed HTTP handler without an external self-fetch or bypass secret.
    return handleKycWebhook(
      new Request(new URL("/api/webhooks/smileid", request.url), {
        method: "POST",
        headers: { "x-mock-signature": signMockResult(raw) },
        body: raw,
      }),
    );
  } catch {
    return Response.json({ errorKey: "errors.validation" }, { status: 400 });
  }
}
