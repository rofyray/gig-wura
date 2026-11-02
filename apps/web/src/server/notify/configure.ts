import "server-only";
import { createTranslator } from "next-intl";
import catalogue from "../../../messages/en-GH.json";
import { configureNotificationTemplates } from "@gigwura/server/notify/templates";
import { registerConciergeNotifications } from "@gigwura/server/concierge/register";
const translate = createTranslator({ locale: "en-GH", messages: catalogue });
const origin =
  process.env.APP_BASE_URL ??
  (process.env.NODE_ENV === "production" ? "" : "http://localhost:3000");
configureNotificationTemplates(
  (key, params) => translate(key as Parameters<typeof translate>[0], params),
  origin,
);
registerConciergeNotifications(
  (key) => translate(key as Parameters<typeof translate>[0]),
  origin,
);
