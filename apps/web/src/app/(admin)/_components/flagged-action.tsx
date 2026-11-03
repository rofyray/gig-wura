"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { ConfirmMoneyAction } from "./primitives";
export function FlaggedAction({
  id,
  kind,
  amount,
  action,
}: {
  id: string;
  kind: "event" | "orphan";
  amount: number;
  action: (
    input: unknown,
  ) => Promise<
    { ok: true; data: { resolved: boolean } } | { ok: false; errorKey: string }
  >;
}) {
  const t = useTranslations(),
    router = useRouter();
  const [reason, setReason] = useState(""),
    [message, setMessage] = useState<string | null>(null),
    [busy, setBusy] = useState(false),
    [done, setDone] = useState(false);
  if (done) return <p role="status">{t("admin.flagged.resolved")}</p>;
  return (
    <section className="admin-review-form">
      <h3>{t("admin.flagged.resolve")}</h3>
      <p>{t("admin.flagged.explanation")}</p>
      <label className="gw-field">
        {t("admin.operations.reason")}
        <textarea
          className="gw-input"
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          minLength={10}
          maxLength={1000}
          disabled={busy}
          required
        />
      </label>
      <ConfirmMoneyAction
        amount={amount}
        onConfirm={async (confirmation) => {
          if (reason.trim().length < 10) {
            setMessage("admin.operations.reasonRequired");
            return;
          }
          setBusy(true);
          setMessage(null);
          try {
            const result = await action({
              id,
              kind,
              reason,
              confirmation,
            });
            if (!result.ok) setMessage(result.errorKey);
            else if (!result.data.resolved) setMessage("admin.flagged.pending");
            else {
              setDone(true);
              router.refresh();
            }
          } catch {
            setMessage("errors.generic");
          } finally {
            setBusy(false);
          }
        }}
      />
      {message && <p role="alert">{t(message)}</p>}
    </section>
  );
}
