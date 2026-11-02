import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

/** Hash only a caller-normalized value; never store the source identifier. */
export function hashIdentifier(
  value: string,
  pepper = process.env.HASH_PEPPER,
): string {
  if (!pepper || pepper.length < 32)
    throw new Error("HASH_PEPPER must have at least 32 characters");
  return createHmac("sha256", pepper).update(value).digest("hex");
}

/** Authenticate the exact request bytes before parsing an external webhook. */
export function verifyHmacHex(
  rawBody: Uint8Array,
  signature: string | null,
  secret: string,
  algorithm: "sha256" | "sha512",
): boolean {
  if (!secret) throw new Error("Webhook secret is required");
  const expected = createHmac(algorithm, secret).update(rawBody).digest();
  if (
    !signature ||
    signature.length !== expected.length * 2 ||
    !/^[0-9a-f]+$/i.test(signature)
  )
    return false;
  return timingSafeEqual(Buffer.from(signature, "hex"), expected);
}
