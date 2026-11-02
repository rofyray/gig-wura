"use client";
import { useContractActions } from "@/components/contracts/action-context";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { z } from "zod";
import { useNotifications } from "@/hooks/useNotifications";

type Item = {
  id: string;
  titleKey: string;
  bodyKey: string;
  params: unknown;
  href: string | null;
  readAt: Date | null;
};
export function NotificationList({ initial }: { initial: Item[] }) {
  const { readNotifications } = useContractActions();

  const t = useTranslations(),
    router = useRouter();
  return (
    <>
      <button
        type="button"
        onClick={() => {
          void (async () => {
            await readNotifications({});
            router.refresh();
          })();
        }}
      >
        {t("notif.list.markAllRead")}
      </button>
      {!initial.length && (
        <p className="workroom-empty">{t("notif.list.empty")}</p>
      )}
      {initial.map((n) => {
        const params = z
          .record(z.string(), z.union([z.string(), z.number()]))
          .catch({})
          .parse(n.params);
        return (
          <Link
            key={n.id}
            className="workroom-notification"
            data-unread={!n.readAt}
            href={n.href ?? "/notifications"}
            onClick={(event) => {
              event.preventDefault();
              void readNotifications({ id: n.id }).then(() =>
                router.push(n.href ?? "/notifications"),
              );
            }}
          >
            <strong>{t(n.titleKey, params)}</strong>
            <p>{t(n.bodyKey, params)}</p>
          </Link>
        );
      })}
    </>
  );
}
export function NotificationBell() {
  const { readNotifications, notificationSummary } = useContractActions();
  const router = useRouter();
  const t = useTranslations(),
    live = useNotifications(),
    [count, setCount] = useState(0);
  useEffect(() => {
    let active = true;
    void notificationSummary({}).then((result) => {
      if (active && result.ok) setCount(result.data.unread);
    });
    return () => {
      active = false;
    };
  }, [live.notifications, notificationSummary]);
  return (
    <details>
      <summary>
        {t("nav.notifications")} {count}
      </summary>
      {live.notifications.slice(0, 10).map((n) => (
        <Link
          key={n.id}
          href={n.href ?? "/notifications"}
          onClick={(event) => {
            event.preventDefault();
            void readNotifications({ id: n.id }).then(() =>
              router.push(n.href ?? "/notifications"),
            );
          }}
        >
          {t(
            n.title_key,
            z
              .record(z.string(), z.union([z.string(), z.number()]))
              .catch({})
              .parse(n.params),
          )}
        </Link>
      ))}
    </details>
  );
}
