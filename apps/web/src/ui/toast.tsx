"use client";
import {
  createContext,
  useContext,
  useState,
  useCallback,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { useTranslations } from "next-intl";
import {
  UNSTABLE_Toast as AriaToast,
  UNSTABLE_ToastContent as AriaToastContent,
  UNSTABLE_ToastQueue as AriaToastQueue,
  UNSTABLE_ToastRegion as AriaToastRegion,
  Button,
  Text,
} from "react-aria-components";
import { X } from "@phosphor-icons/react/dist/csr/X";
import { cx } from "./cx";

export interface ToastMessage {
  title: string;
  description?: string;
}
/** No timeout by default: important outcomes remain until explicitly dismissed. */
export function createToastQueue() {
  return new AriaToastQueue<ToastMessage>({ maxVisibleToasts: 3 });
}
type Queue = ReturnType<typeof createToastQueue>;
const ToastContext = createContext<Queue | null>(null);

export function useToastQueue() {
  const queue = useContext(ToastContext);
  if (!queue) throw new Error("useToastQueue requires ToastProvider");
  return queue;
}

/** Mount once per application shell; the queue belongs to that React tree, never an SSR singleton. */
export function ToastProvider({
  children,
  aboveActionBar = false,
  className,
}: {
  children: ReactNode;
  aboveActionBar?: boolean;
  className?: string;
}) {
  const [queue] = useState(createToastQueue);
  const t = useTranslations();
  const subscribe = useCallback(
    (listener: () => void) => queue.subscribe(listener),
    [queue],
  );
  const visibleCount = useSyncExternalStore(
    subscribe,
    () => queue.visibleToasts.length,
    () => 0,
  );
  return (
    <ToastContext.Provider value={queue}>
      {children}
      {visibleCount > 0 && (
        <AriaToastRegion
          queue={queue}
          aria-label={t("nav.notifications")}
          data-above-actions={aboveActionBar || undefined}
          className={cx("gw-toast-region", className)}
        >
          {({ toast }) => (
            <AriaToast toast={toast} className="gw-toast gw-queued-toast">
              <AriaToastContent>
                <Text slot="title" className="gw-strong">
                  {toast.content.title}
                </Text>
                {toast.content.description && (
                  <Text slot="description">{toast.content.description}</Text>
                )}
              </AriaToastContent>
              <Button
                slot="close"
                className="gw-icon-button gw-toast-close"
                aria-label={t("common.action.close")}
              >
                <X aria-hidden size={20} />
              </Button>
            </AriaToast>
          )}
        </AriaToastRegion>
      )}
    </ToastContext.Provider>
  );
}
