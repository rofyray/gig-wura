import "server-only";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { users, type Transaction } from "@gigwura/db";
import { notif_type } from "@gigwura/shared/enums";
export const notificationPrefsSchema = z.strictObject({
  email: z.partialRecord(z.enum(notif_type), z.boolean()),
  sms: z.strictObject({ money_events: z.boolean() }),
});
export async function updateNotificationPrefs(
  tx: Transaction,
  userId: string,
  input: z.infer<typeof notificationPrefsSchema>,
) {
  const prefs = notificationPrefsSchema.parse(input);
  prefs.email.account_status = true;
  prefs.email.payout_failed = true;
  await tx
    .update(users)
    .set({ notificationPrefs: prefs })
    .where(eq(users.id, userId));
  return prefs;
}
