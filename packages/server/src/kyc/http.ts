import "server-only";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { getDatabase, safetyEvents } from "@gigwura/db";
import { createLogger } from "../log";
import { KycSignatureError } from "./providers";
import { createKycService } from "./service";

class KycBodyTooLargeError extends Error {}

export async function readBoundedBody(
  request: Request,
  limit = 262144,
): Promise<Buffer> {
  const declared = Number(request.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > limit)
    throw new KycBodyTooLargeError("Request too large");
  const reader = request.body?.getReader();
  if (!reader) return Buffer.alloc(0);
  const parts: Uint8Array[] = [];
  let length = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > limit) {
        await reader.cancel();
        throw new KycBodyTooLargeError("Request too large");
      }
      parts.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  return Buffer.concat(parts);
}
export function createKycWebhookHandler(deps: {
  process: (headers: Headers, body: Buffer) => Promise<{ duplicate: boolean }>;
  signatureFailure: () => Promise<void>;
  log?: (event: string, detail: Readonly<Record<string, unknown>>) => void;
}) {
  return async function POST(request: Request) {
    const log = deps.log ?? createLogger(randomUUID());
    try {
      const rawBody = await readBoundedBody(request);
      const result = await deps.process(request.headers, rawBody);
      return Response.json(
        { status: "ok", ...result },
        { headers: { "Cache-Control": "no-store" } },
      );
    } catch (error) {
      if (error instanceof KycSignatureError) {
        try {
          await deps.signatureFailure();
        } catch {
          log("kyc.signature_audit_failed", {});
        }
        return Response.json({ errorKey: "errors.forbidden" }, { status: 401 });
      }
      if (error instanceof KycBodyTooLargeError)
        return Response.json(
          { errorKey: "errors.validation" },
          { status: 413 },
        );
      if (error instanceof z.ZodError || error instanceof SyntaxError)
        return Response.json(
          { errorKey: "errors.validation" },
          { status: 400 },
        );
      // Deliberately never attach exception/context, request or provider payload.
      log("kyc.webhook_failed", {});
      return Response.json({ errorKey: "errors.generic" }, { status: 500 });
    }
  };
}
export const handleKycWebhook = createKycWebhookHandler({
  process: (headers, body) => createKycService().processWebhook(headers, body),
  signatureFailure: async () => {
    await getDatabase()
      .insert(safetyEvents)
      .values({
        type: "webhook_signature_failed",
        detail: { provider: "smileid" },
      });
  },
});
