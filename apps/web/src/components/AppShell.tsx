"use client";
import Link from "next/link";
import { type ReactNode } from "react";
import { SquaresFour } from "@phosphor-icons/react/dist/csr/SquaresFour";
import { House } from "@phosphor-icons/react/dist/csr/House";
import { MagnifyingGlass } from "@phosphor-icons/react/dist/csr/MagnifyingGlass";
import { ChatsCircle } from "@phosphor-icons/react/dist/csr/ChatsCircle";
import { Briefcase } from "@phosphor-icons/react/dist/csr/Briefcase";
import { Wallet } from "@phosphor-icons/react/dist/csr/Wallet";
import { UserCircle } from "@phosphor-icons/react/dist/csr/UserCircle";
import { Receipt } from "@phosphor-icons/react/dist/csr/Receipt";
import { CaretLeft } from "@phosphor-icons/react/dist/csr/CaretLeft";
import { useTranslations } from "next-intl";
import { cx } from "../ui/cx";
import { CategoryBand, type CategoryId } from "../ui/signature";
export type ShellTab =
  "home" | "explore" | "jobs" | "messages" | "contracts" | "wallet" | "account";
export function Brand({ className }: { className?: string }) {
  const t = useTranslations();
  return (
    <span className={cx("gw-brand", className)}>
      <span className="gw-logo" aria-hidden>
        <SquaresFour weight="fill" size={20} />
      </span>
      {t("nav.brand")}
    </span>
  );
}
export function AppShell({
  title,
  subtitle,
  mode = "client",
  active = "home",
  links,
  children,
  actionBar,
  aside,
  headerAction,
  backHref,
  categoryId,
  categoryHeader = false,
  className,
}: {
  title: string;
  subtitle?: string;
  mode?: "client" | "freelancer";
  active?: ShellTab;
  links: Record<ShellTab, string>;
  children: ReactNode;
  actionBar?: ReactNode;
  aside?: ReactNode;
  headerAction?: ReactNode;
  backHref?: string;
  categoryId?: CategoryId;
  categoryHeader?: boolean;
  className?: string;
}) {
  const t = useTranslations();
  const items =
    mode === "client"
      ? [
          { id: "home" as const, icon: House },
          { id: "explore" as const, icon: MagnifyingGlass },
          { id: "messages" as const, icon: ChatsCircle },
          { id: "contracts" as const, icon: Receipt },
          { id: "account" as const, icon: UserCircle },
        ]
      : [
          { id: "home" as const, icon: House },
          { id: "jobs" as const, icon: Briefcase },
          { id: "messages" as const, icon: ChatsCircle },
          { id: "wallet" as const, icon: Wallet },
          { id: "account" as const, icon: UserCircle },
        ];
  const topbar = (
    <header className="gw-topbar">
      {backHref && (
        <Link
          className="gw-icon-button"
          href={backHref}
          aria-label={t("common.action.back")}
        >
          <CaretLeft size={24} aria-hidden />
        </Link>
      )}
      <div className="gw-topbar-title">
        <h1>{title}</h1>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {headerAction}
    </header>
  );
  return (
    <div
      className={cx("gw-shell", className)}
      data-workroom={Boolean(actionBar) || undefined}
    >
      <Link href="#main-content" className="gw-skip">
        {t("nav.skipToContent")}
      </Link>
      <nav
        className="gw-navigation"
        aria-label={t(
          mode === "client" ? "nav.modeClient" : "nav.modeFreelancer",
        )}
      >
        <Link className="gw-rail-brand" href={links.home}>
          <Brand />
        </Link>
        {items.map(({ id, icon: Icon }) => (
          <Link
            key={id}
            href={links[id]}
            aria-current={active === id ? "page" : undefined}
          >
            <Icon
              size={24}
              weight={active === id ? "fill" : "regular"}
              aria-hidden
            />
            <span>{t(`nav.tab.${id}`)}</span>
          </Link>
        ))}
      </nav>
      <div className="gw-shell-body">
        {categoryId && !categoryHeader && (
          <CategoryBand categoryId={categoryId} />
        )}
        {categoryHeader && categoryId ? (
          <CategoryBand
            categoryId={categoryId}
            variant="header"
            className="gw-shell-category-header"
          >
            {topbar}
          </CategoryBand>
        ) : (
          topbar
        )}
        <div className="gw-shell-columns">
          <main className="gw-main gw-shell-main" id="main-content">
            {children}
          </main>
          {aside && <aside className="gw-summary-pane">{aside}</aside>}
        </div>
        {actionBar}
      </div>
    </div>
  );
}
