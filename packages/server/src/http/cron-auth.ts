import "server-only";
import { timingSafeEqual } from "node:crypto";
export function isCronAuthorized(
  header: string | null,
  secret: string | undefined = process.env.CRON_SECRET,
): boolean {
  if (!secret || secret.length < 32 || !header) return false;
  const actual = Buffer.from(header),
    expected = Buffer.from(`Bearer ${secret}`);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}
