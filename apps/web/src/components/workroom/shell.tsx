import { NotificationBell } from "@/components/notifications/notifications";
import { ContractActionsServer } from "@/components/contracts/action-server";
import Link from "next/link";
import type { ReactNode } from "react";
import { getTranslations } from "next-intl/server";
import { SupportLink } from "@/components/support/SupportLink";
import "./workroom.css";
export async function WorkroomShell({ children }: { children: ReactNode }) {
  const t = await getTranslations();
  return (
    <ContractActionsServer>
      <div className="workroom-shell">
        <nav className="workroom-nav" aria-label={t("nav.workroom")}>
          <Link href="/">{t("nav.brand")}</Link>
          <Link href="/workroom">{t("contracts.list.title")}</Link>
          <Link href="/messages">{t("nav.messages")}</Link>
          <Link href="/notifications">{t("nav.notifications")}</Link>
          <NotificationBell />
          <SupportLink />
        </nav>
        <main id="main-content">{children}</main>
      </div>
    </ContractActionsServer>
  );
}
