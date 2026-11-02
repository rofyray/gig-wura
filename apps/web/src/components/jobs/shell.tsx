import Link from "next/link";
import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import "./jobs.css";
export async function JobShell({ children }: { children: ReactNode }) {
  const t = await getTranslations();
  return (
    <div className="job-shell">
      <nav className="job-nav" aria-label={t("nav.tab.jobs")}>
        <Link href="/">{t("nav.brand")}</Link>
        <Link href="/jobs/find">{t("nav.findWork")}</Link>
        <Link href="/jobs">{t("nav.jobs")}</Link>
        <Link href="/proposals">{t("nav.proposals")}</Link>
        <Link href="/messages">{t("nav.messages")}</Link>
      </nav>
      <main id="main-content">{children}</main>
    </div>
  );
}
