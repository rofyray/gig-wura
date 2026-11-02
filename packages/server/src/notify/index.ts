export { notify, drainOutbox, registerNotificationTemplate } from "./outbox";
export type { NotificationParams, NotificationTemplate } from "./outbox";
export type {
  EmailAdapter,
  SmsAdapter,
  EmailMessage,
  SmsMessage,
} from "./adapters";
export {
  NOTIF_TEMPLATES,
  configureNotificationTemplates,
  renderNotification,
  notificationHref,
} from "./templates";
export {
  updateNotificationPrefs,
  notificationPrefsSchema,
} from "./preferences";
