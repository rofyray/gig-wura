"use server";
import { action } from "../../lib/action";
import {
  notificationPrefsSchema,
  updateNotificationPrefs as updatePrefs,
} from "@gigwura/server/notify/preferences";
export const updateNotificationPrefs = action(
  notificationPrefsSchema,
  (input, { user, tx }) => updatePrefs(tx, user.id, input),
);
