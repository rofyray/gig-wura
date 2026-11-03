"use client";
import { useContractActions } from "@/components/contracts/action-context";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { z } from "zod";
import { Bell } from "@phosphor-icons/react/dist/csr/Bell";
import { CheckCircle } from "@phosphor-icons/react/dist/csr/CheckCircle";
import { useNotifications } from "@/hooks/useNotifications";
import "./notifications.css";

const readEvent = "gigwura:notifications-read";
const notificationParams = z
  .record(z.string(), z.union([z.string(), z.number()]))
  .catch({});
type Item = {
  id: string;
  titleKey: string;
  bodyKey: string;
  params: unknown;
  href: string | null;
  readAt: Date | null;
};
function changed() {
  window.dispatchEvent(new Event(readEvent));
}
export function NotificationList({ initial }: { initial: Item[] }) {
  const { readNotifications } = useContractActions();
  const t = useTranslations(),
    router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(false);
  const [readIds, setReadIds] = useState<Set<string>>(() => new Set());
  async function markRead(id?: string) {
    if (pending) return false;
    setPending(true);
    setError(false);
    try {
      const result = await readNotifications(id ? { id } : {});
      if (!result.ok) {
        setError(true);
        return false;
      }
      setReadIds(
        (prior) =>
          new Set([...prior, ...(id ? [id] : initial.map((n) => n.id))]),
      );
      changed();
      router.refresh();
      return true;
    } catch {
      setError(true);
      return false;
    } finally {
      setPending(false);
    }
  }
  return (
    <>
      <button
        className="gw-notification-read-all"
        type="button"
        disabled={pending}
        onClick={() => void markRead()}
      >
        <CheckCircle size={18} aria-hidden />
        {t("notif.list.markAllRead")}
      </button>
      {error && (
        <p role="alert" className="gw-notification-error">
          {t("notif.list.readFailed")}
        </p>
      )}
      {!initial.length && (
        <p className="workroom-empty">{t("notif.list.empty")}</p>
      )}
      {initial.map((n) => {
        const params = notificationParams.parse(n.params);
        return (
          <Link
            key={n.id}
            className="workroom-notification"
            data-unread={!n.readAt && !readIds.has(n.id)}
            href={n.href ?? "/notifications"}
            onClick={(event) => {
              if (
                event.metaKey ||
                event.ctrlKey ||
                event.shiftKey ||
                event.altKey
              )
                return;
              event.preventDefault();
              void markRead(n.id).then((ok) => {
                if (ok) router.push(n.href ?? "/notifications");
              });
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
  const router = useRouter(),
    t = useTranslations(),
    live = useNotifications();
  const [count, setCount] = useState<number | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [readError, setReadError] = useState(false);
  const [pending, setPending] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const request = useRef(0),
    details = useRef<HTMLDetailsElement>(null);
  const panelId = useId();
  const refresh = useCallback(async () => {
    const current = ++request.current;
    try {
      const result = await notificationSummary({});
      if (current !== request.current) return;
      if (result.ok) {
        setCount(Math.max(0, result.data.unread));
        setLoadError(false);
      } else {
        setCount(null);
        setLoadError(true);
      }
    } catch {
      if (current !== request.current) return;
      setCount(null);
      setLoadError(true);
    }
  }, [notificationSummary]);
  useEffect(() => {
    if (live.status === "signed_out") {
      ++request.current;
      setCount(null);
      setLoadError(false);
      if (details.current) details.current.open = false;
      return;
    }
    // The independent mount request loads the total without a WebSocket.
    // Coalesce subsequent read_at updates into one server action.
    if (live.status === "idle" || live.status === "loading") return;
    const timer = window.setTimeout(() => void refresh(), 120);
    return () => {
      window.clearTimeout(timer);
      ++request.current;
    };
  }, [live.notifications, live.status, refresh]);
  useEffect(() => {
    // The badge's total is available even if realtime cannot connect.
    void refresh();
    const update = () => {
      void refresh();
      live.retry();
    };
    const visible = () => {
      if (document.visibilityState === "visible") update();
    };
    window.addEventListener(readEvent, update);
    window.addEventListener("focus", update);
    document.addEventListener("visibilitychange", visible);
    return () => {
      ++request.current;
      window.removeEventListener(readEvent, update);
      window.removeEventListener("focus", update);
      document.removeEventListener("visibilitychange", visible);
    };
  }, [refresh, live.retry]);
  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (
        event.target instanceof Node &&
        !details.current?.contains(event.target) &&
        details.current
      )
        details.current.open = false;
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);
  const label =
    count !== null && count > 0
      ? `${t("nav.notifications")}: ${t("notif.list.unreadCount", { count })}`
      : t("nav.notifications");
  return (
    <details
      className="gw-notification-bell"
      ref={details}
      onToggle={(event) => {
        setOpen(event.currentTarget.open);
        if (event.currentTarget.open) {
          void refresh();
          live.retry();
        }
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape" && details.current?.open) {
          details.current.open = false;
          details.current.querySelector("summary")?.focus();
          event.preventDefault();
        }
      }}
    >
      <summary
        className="gw-notification-trigger"
        aria-label={label}
        aria-expanded={open}
        aria-controls={panelId}
      >
        <Bell size={24} weight={count ? "fill" : "regular"} aria-hidden />
        {count !== null && count > 0 && (
          <span className="gw-notification-badge" aria-hidden>
            {count > 99 ? "99+" : count}
          </span>
        )}
      </summary>
      <div className="gw-notification-panel" id={panelId}>
        <div className="gw-notification-heading">
          <strong>{t("notif.list.title")}</strong>
          <Link
            href="/notifications"
            onClick={() => {
              if (details.current) details.current.open = false;
            }}
          >
            {t("notif.list.viewAll")}
          </Link>
        </div>
        {loadError || live.error ? (
          <p className="gw-notification-error" role="status">
            {t("notif.list.loadFailed")}
          </p>
        ) : null}
        {readError && (
          <p className="gw-notification-error" role="alert">
            {t("notif.list.readFailed")}
          </p>
        )}
        {live.status === "loading" || live.status === "idle" ? (
          <p className="gw-notification-empty">{t("common.label.loading")}</p>
        ) : !live.error && !live.notifications.length ? (
          <p className="gw-notification-empty">{t("notif.list.empty")}</p>
        ) : null}
        <ul className="gw-notification-items">
          {live.notifications.slice(0, 10).map((n) => (
            <li key={n.id}>
              <Link
                href={n.href ?? "/notifications"}
                data-unread={!n.read_at}
                aria-disabled={pending === n.id || undefined}
                onClick={(event) => {
                  if (
                    event.metaKey ||
                    event.ctrlKey ||
                    event.shiftKey ||
                    event.altKey
                  )
                    return;
                  event.preventDefault();
                  if (pending) return;
                  setPending(n.id);
                  setReadError(false);
                  void (async () => {
                    try {
                      const result = await readNotifications({ id: n.id });
                      if (!result.ok) {
                        setReadError(true);
                        return;
                      }
                      changed();
                      live.retry();
                      if (details.current) details.current.open = false;
                      router.push(n.href ?? "/notifications");
                      router.refresh();
                    } catch {
                      setReadError(true);
                    } finally {
                      setPending(null);
                    }
                  })();
                }}
              >
                <span className="gw-notification-dot" aria-hidden />
                <span>
                  <strong>
                    {t(n.title_key, notificationParams.parse(n.params))}
                  </strong>
                  <span className="gw-notification-body">
                    {t(n.body_key, notificationParams.parse(n.params))}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </details>
  );
}
