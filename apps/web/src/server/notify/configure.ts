import "server-only";
import { createTranslator } from "next-intl";
import catalogue from "../../../messages/en-GH.json";
import { configureNotificationTemplates } from "@gigwura/server/notify/templates";
const translate = createTranslator({ locale: "en-GH", messages: catalogue });
configureNotificationTemplates(
  (key, params) => translate(key as Parameters<typeof translate>[0], params),
  process.env.APP_URL ??
    process.env.NEXT_PUBLIC_APP_URL ??
    (process.env.NODE_ENV === "production" ? "" : "http://localhost:3000"),
);
