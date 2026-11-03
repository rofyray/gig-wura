"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  SquaresFour,
  UserList,
  ShieldCheck,
  Eye,
  Flag,
  Scales,
  Wallet,
  ChatCircleText,
  Handshake,
  Users,
  SlidersHorizontal,
  Tag,
  ListChecks,
  Key,
  List,
  type Icon,
} from "@phosphor-icons/react";

const icons: Record<string, Icon> = {
  overview: SquaresFour,
  applications: UserList,
  verification: ShieldCheck,
  moderation: Eye,
  reports: Flag,
  disputes: Scales,
  payments: Wallet,
  concierge: ChatCircleText,
  contracts: Handshake,
  users: Users,
  config: SlidersHorizontal,
  taxonomy: Tag,
  audit: ListChecks,
  access: Key,
};

export function AdminNavigation({
  label,
  items,
}: {
  label: string;
  items: {
    path: string;
    key: string;
    label: string;
    count?: number | undefined;
  }[];
}) {
  const pathname = usePathname();
  const navigation = (
    <nav aria-label={label} className="admin-navigation">
      {items.map((item) => {
        const active =
          pathname === item.path ||
          (item.path !== "/admin" && pathname.startsWith(`${item.path}/`));
        const ItemIcon = icons[item.key] ?? SquaresFour;
        return (
          <Link
            key={item.path}
            href={item.path}
            onClick={(event) => {
              event.currentTarget.closest("details")?.removeAttribute("open");
            }}
            aria-current={active ? "page" : undefined}
          >
            <ItemIcon
              size={21}
              weight={active ? "fill" : "regular"}
              aria-hidden="true"
            />
            <span className="admin-nav-label">{item.label}</span>
            {item.count !== undefined && item.count > 0 && (
              <span className="admin-nav-count">
                {item.count > 99 ? "99+" : item.count}
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );
  return (
    <>
      <div className="admin-navigation-desktop">{navigation}</div>
      <details className="admin-navigation-mobile">
        <summary>
          <List size={20} weight="bold" aria-hidden="true" />
          {label}
        </summary>
        {navigation}
      </details>
    </>
  );
}
