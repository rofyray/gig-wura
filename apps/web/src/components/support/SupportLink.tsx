import "server-only";
import {
  supportWhatsAppHref,
  type SupportContext,
} from "@gigwura/server/support/index";
import { getT } from "../../lib/i18n";

/** Server rendered: the support number is never exposed as a client environment variable. */
export async function SupportLink({
  context = {},
  className,
}: {
  context?: SupportContext;
  className?: string;
}) {
  const t = await getT();
  const href = supportWhatsAppHref(context, { translate: t });
  return href ? (
    <a
      href={href}
      className={className}
      target="_blank"
      rel="noopener noreferrer"
    >
      {t("common.action.getHelp")}
    </a>
  ) : (
    <a href="/help" className={className}>
      {t("nav.help")}
    </a>
  );
}
