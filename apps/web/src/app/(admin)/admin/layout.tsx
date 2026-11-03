import type { Metadata } from "next";
import { NotificationBell } from "@/components/notifications/notifications";
import { ContractActionsServer } from "@/components/contracts/action-server";
import { SquaresFour, ShieldCheck } from "@phosphor-icons/react/dist/ssr";
import { AdminNavigation } from "../_components/admin-navigation";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import {
  adminNavigation,
  hasScope,
  adminScopes,
} from "@gigwura/server/admin/context";
import { getAdminContext, withAdmin } from "../../../server/admin/context";
import "./admin.css";
import { adminQueueCounts } from "@gigwura/server/admin/stats";
export const metadata: Metadata = { robots: { index: false, follow: false } };
export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const actor = await getAdminContext();
  const t = await getTranslations("admin");
  const scope = adminScopes.find((s) => actor.scopes.includes(s))!;
  const counts = await withAdmin(scope, (id) => adminQueueCounts(id, scope));
  const items = adminNavigation
    .filter(
      (item) =>
        hasScope(actor.scopes, item.scope) ||
        (item.alternativeScope &&
          hasScope(actor.scopes, item.alternativeScope)),
    )
    .map((item) => ({
      path: item.path,
      key: item.key,
      label: t(`nav.${item.key}`),
      count: counts[item.key],
    }));
  if (hasScope(actor.scopes, "super"))
    items.push({
      path: "/admin/access",
      key: "access",
      label: t("shell.access"),
      count: undefined,
    });
  return (
    <div className="admin-shell">
      <aside className="admin-sidebar">
        <Link href="/admin" className="admin-brand">
          <span className="admin-brand-mark">
            <SquaresFour size={22} weight="fill" aria-hidden="true" />
          </span>
          {t("shell.title")}
        </Link>
        {process.env.VERCEL_ENV !== "production" && (
          <p role="status">{t("shell.staging")}</p>
        )}
        <AdminNavigation label={t("shell.navigation")} items={items} />
      </aside>
      <main className="gw-main">
        <div className="admin-topbar">
          <p className="admin-session">
            <ShieldCheck size={20} weight="duotone" aria-hidden="true" />
            {t("shell.session")}
          </p>
          <ContractActionsServer>
            <NotificationBell />
          </ContractActionsServer>
        </div>
        {children}
      </main>
    </div>
  );
}
