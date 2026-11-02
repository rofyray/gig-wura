import type { Metadata } from "next";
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
  return (
    <div className="admin-shell">
      <aside>
        <Link href="/admin" className="admin-brand">
          {t("shell.title")}
        </Link>
        {process.env.VERCEL_ENV !== "production" && (
          <p role="status">{t("shell.staging")}</p>
        )}
        <nav aria-label={t("shell.navigation")}>
          {adminNavigation
            .filter(
              (item) =>
                hasScope(actor.scopes, item.scope) ||
                (item.alternativeScope &&
                  hasScope(actor.scopes, item.alternativeScope)),
            )
            .map((item) => (
              <Link key={item.path} href={item.path}>
                {t(`nav.${item.key}`)}
                {counts[item.key] !== undefined && (
                  <span className="admin-nav-count">{counts[item.key]}</span>
                )}
              </Link>
            ))}
          {hasScope(actor.scopes, "super") && (
            <Link href="/admin/access">{t("shell.access")}</Link>
          )}
        </nav>
      </aside>
      <main className="gw-main">
        <p role="status" className="admin-session">
          {t("shell.session")}
        </p>
        {children}
      </main>
    </div>
  );
}
