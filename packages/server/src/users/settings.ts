import "server-only";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import {
  getDatabase,
  users,
  type Database,
  type Transaction,
} from "@gigwura/db";
import { notif_type } from "@gigwura/shared/enums";
import { DomainError } from "@gigwura/shared/errors";
export const notificationPreferencesSchema = z.strictObject({
  email: z.partialRecord(z.enum(notif_type), z.boolean()),
  sms: z.strictObject({ money_events: z.boolean() }),
});
export async function updateNotificationPrefs(
  userId: string,
  input: unknown,
  db: Database | Transaction = getDatabase(),
) {
  const prefs = notificationPreferencesSchema.parse(input);
  const rows = await db
    .update(users)
    .set({ notificationPrefs: prefs })
    .where(and(eq(users.id, userId), eq(users.status, "active")))
    .returning({ status: users.status });
  if (!rows.length) throw new DomainError("UNAUTHENTICATED");
  return prefs;
}
