import "server-only";
import { randomBytes } from "node:crypto";
import { and, eq, gt, isNull } from "drizzle-orm";
import {
  getDatabase,
  stepUpTokens,
  users,
  type Database,
  type Transaction,
} from "@gigwura/db";
import { DomainError } from "@gigwura/shared/errors";
import { hashIdentifier } from "../crypto";
import { currentAuthContext } from "./context";
import { canReceivePayouts } from "../payouts/eligibility";
export const stepUpPurposes = [
  "payout_method",
  "withdrawal",
  "change_phone",
] as const;
export type StepUpPurpose = (typeof stepUpPurposes)[number];
export function hasRecentOtp(
  amr: readonly { method: string; timestamp: number }[],
  now = new Date(),
) {
  const seconds = now.getTime() / 1000;
  return amr.some(
    ({ method, timestamp }) =>
      method === "otp" &&
      Number.isFinite(timestamp) &&
      timestamp <= seconds &&
      timestamp > seconds - 600,
  );
}
async function sessionAlive(
  db: Database | Transaction,
  userId: string,
  sessionId: string,
  purpose: string,
) {
  const ctx = currentAuthContext(userId);
  if (ctx.sessionId !== sessionId) throw new DomainError("UNAUTHENTICATED");
  const [user] = await db
    .select({ status: users.status, suspension: users.suspension })
    .from(users)
    .where(eq(users.id, userId));
  if (
    user?.status !== "active" &&
    !(purpose === "withdrawal" && canReceivePayouts(user))
  )
    throw new DomainError("UNAUTHENTICATED");
}
/** Current, verified session AMR or a single-use token bound to that session and purpose. */
export async function requireStepUp(
  userId: string,
  purpose: string,
  db: Database | Transaction = getDatabase(),
) {
  if (!stepUpPurposes.includes(purpose as StepUpPurpose))
    throw new DomainError("VALIDATION");
  const ctx = currentAuthContext(userId);
  await sessionAlive(db, userId, ctx.sessionId, purpose);
  if (hasRecentOtp(ctx.amr)) return;
  if (!ctx.stepUpToken) throw new DomainError("STEP_UP_REQUIRED");
  const rows = await db
    .update(stepUpTokens)
    .set({ usedAt: new Date() })
    .where(
      and(
        eq(stepUpTokens.userId, userId),
        eq(stepUpTokens.purpose, `${ctx.sessionId}:${purpose}`),
        eq(stepUpTokens.tokenHash, hashIdentifier(ctx.stepUpToken)),
        isNull(stepUpTokens.usedAt),
        gt(stepUpTokens.expiresAt, new Date()),
      ),
    )
    .returning({ id: stepUpTokens.id });
  if (!rows.length) throw new DomainError("STEP_UP_REQUIRED");
}
/** Called after a real OTP exchange has refreshed the verified session AMR. */
export async function issueStepUpToken(
  userId: string,
  purpose: StepUpPurpose,
  db: Database | Transaction = getDatabase(),
) {
  const ctx = currentAuthContext(userId);
  await sessionAlive(db, userId, ctx.sessionId, purpose);
  if (!hasRecentOtp(ctx.amr)) throw new DomainError("STEP_UP_REQUIRED");
  const token = randomBytes(32).toString("base64url");
  await db.insert(stepUpTokens).values({
    userId,
    purpose: `${ctx.sessionId}:${purpose}`,
    tokenHash: hashIdentifier(token),
    expiresAt: new Date(Date.now() + 600_000),
  });
  return token;
}
