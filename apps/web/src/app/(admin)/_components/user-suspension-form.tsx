"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { suspensionReasons } from "@gigwura/shared/trust/reasons";
export function UserSuspensionForm({
  userId,
  suspended,
  action,
}: {
  userId: string;
  suspended: boolean;
  action: (input: unknown) => Promise<{ ok: boolean; errorKey?: string }>;
}) {
  const t = useTranslations("admin.suspension"),
    errors = useTranslations(),
    router = useRouter();
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  return (
    <section className="admin-review-form">
      <h2>{t("title")}</h2>
      <p>{t(suspended ? "restoreHint" : "suspendHint")}</p>
      <form
        key={suspended ? "restore" : "suspend"}
        onSubmit={(event) => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          setBusy(true);
          void action({
            userId,
            operation: suspended ? "restore" : "suspend",
            reason: data.get("reason"),
            confirmed: data.get("confirmed") === "on",
            ...(!suspended ? { reasonCode: data.get("reasonCode") } : {}),
          })
            .then((result) => {
              setMessage(
                result.ok
                  ? t("saved")
                  : errors(result.errorKey ?? "errors.generic"),
              );
              if (result.ok) router.refresh();
            })
            .catch(() => setMessage(errors("errors.generic")))
            .finally(() => setBusy(false));
        }}
      >
        <fieldset disabled={busy} className="admin-stack">
          {!suspended && (
            <label className="gw-field">
              {t("reasonCode")}
              <select className="gw-input" name="reasonCode" required>
                {suspensionReasons.map((reason) => (
                  <option key={reason} value={reason}>
                    {t(`reasons.${reason}`)}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className="gw-field">
            {t(suspended ? "note" : "message")}
            <textarea
              className="gw-input"
              name="reason"
              minLength={20}
              maxLength={2000}
              required
            />
          </label>
          <label className="admin-checkbox">
            <input type="checkbox" name="confirmed" required />
            {t("confirm")}
          </label>
          <button className="gw-button" type="submit">
            {t(suspended ? "restore" : "suspend")}
          </button>
        </fieldset>
      </form>
      {message && <p role="status">{message}</p>}
    </section>
  );
}
