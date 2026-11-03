"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
export function ReportForm({
  id,
  targetType,
  canSuspend,
  action,
}: {
  id: string;
  targetType: string;
  canSuspend: boolean;
  action: (input: unknown) => Promise<{ ok: boolean; errorKey?: string }>;
}) {
  const t = useTranslations(),
    router = useRouter();
  const [decision, setDecision] = useState("dismiss");
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const decisions = [
    "dismiss",
    ...(targetType === "review"
      ? ["hide_review"]
      : targetType === "service"
        ? ["unpublish_service"]
        : targetType === "job"
          ? ["close_job"]
          : targetType === "user"
            ? ["restrict_messaging", ...(canSuspend ? ["suspend_user"] : [])]
            : []),
    "note",
  ];
  if (saved) return <p role="status">{t("admin.trust.reportSaved")}</p>;
  return (
    <form
      className="admin-review-form"
      onSubmit={(event) => {
        event.preventDefault();
        if (busy) return;
        const data = new FormData(event.currentTarget);
        const rawReason = data.get("reason");
        const reason = typeof rawReason === "string" ? rawReason.trim() : "";
        if (reason.length < 10) {
          setMessage("admin.operations.reasonRequired");
          return;
        }
        setBusy(true);
        setMessage(null);
        void (async () => {
          try {
            const result = await action({ id, action: decision, reason });
            if (result.ok) {
              setSaved(true);
              router.refresh();
            } else setMessage(result.errorKey ?? "errors.generic");
          } catch {
            setMessage("errors.generic");
          } finally {
            setBusy(false);
          }
        })();
      }}
    >
      <h3>{t("admin.operations.decision")}</h3>
      <fieldset disabled={busy} className="admin-stack">
        <label className="gw-field">
          {t("admin.operations.decision")}
          <select
            className="gw-input"
            value={decision}
            onChange={(event) => setDecision(event.target.value)}
          >
            {decisions.map((value) => (
              <option key={value} value={value}>
                {t(`admin.trust.${value}`)}
              </option>
            ))}
          </select>
        </label>
        <label className="gw-field">
          {t("admin.operations.reason")}
          <textarea
            className="gw-input"
            name="reason"
            required
            minLength={10}
            maxLength={2000}
          />
        </label>
        <button className="gw-button" type="submit">
          {t("admin.operations.submit")}
        </button>
      </fieldset>
      {message && <p role="alert">{t(message)}</p>}
    </form>
  );
}
