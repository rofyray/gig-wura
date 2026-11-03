"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
export function ContractReviewForm({
  id,
  action,
}: {
  id: string;
  action: (input: unknown) => Promise<{ ok: boolean; errorKey?: string }>;
}) {
  const t = useTranslations("admin.contractReviews"),
    errors = useTranslations(),
    router = useRouter();
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  return (
    <form
      className="admin-stack"
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        setBusy(true);
        void action({
          id,
          reason: data.get("reason"),
          confirmed: data.get("confirmed") === "on",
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
      <fieldset className="admin-stack" disabled={busy}>
        <label className="gw-field">
          {t("note")}
          <textarea
            className="gw-input"
            name="reason"
            minLength={20}
            maxLength={500}
            required
          />
        </label>
        <label className="admin-checkbox">
          <input type="checkbox" name="confirmed" required />
          {t("confirm")}
        </label>
        <button className="gw-button" type="submit">
          {t("complete")}
        </button>
      </fieldset>
      {message && <p role="status">{message}</p>}
    </form>
  );
}
