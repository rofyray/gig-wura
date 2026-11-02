import "server-only";
import { registerNotificationTemplate } from "../notify";
export function registerConciergeNotifications(
  t: (key: string) => string,
  origin: string,
) {
  registerNotificationTemplate("concierge_ops", (params) => ({
    subject: t("concierge.ops.title"),
    text: `${t("concierge.ops.body")}\n${new URL(`/admin/concierge?id=${encodeURIComponent(String(params.requestId))}`, origin).href}`,
  }));
}
