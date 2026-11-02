"use client";
import type { TrustActions } from "./types";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Button } from "@/ui/primitives";
import { reportReasons } from "@gigwura/shared/trust/reasons";
import "./trust.css";
export function ReportBlockControls({
  targetType,
  targetId,
  userId,
  name,
  actions,
}: {
  targetType: "user" | "service" | "job" | "message" | "review";
  targetId: string;
  userId?: string;
  name?: string;
  actions: TrustActions;
}) {
  const t = useTranslations(),
    router = useRouter(),
    [error, setError] = useState(""),
    [success, setSuccess] = useState(""),
    [busy, setBusy] = useState(false);
  return (
    <div className="gw-trust-stack">
      <details className="gw-trust-card">
        <summary>{t("safety.report.title", { target: targetType })}</summary>
        <form
          onSubmit={(e) => {
            void (async () => {
              e.preventDefault();
              const data = new FormData(e.currentTarget);
              setBusy(true);
              setError("");
              try {
                const result = await actions.createReportAction({
                  targetType,
                  targetId,
                  reasonCode: data.get("reasonCode"),
                  details: data.get("details"),
                });
                if (result.ok) setSuccess("safety.report.sent");
                else setError(result.errorKey);
              } catch {
                setError("errors.generic");
              } finally {
                setBusy(false);
              }
            })();
          }}
        >
          <label className="gw-trust-field">
            {t("safety.report.reason.label")}
            <select name="reasonCode" required>
              {reportReasons.map((reason) => (
                <option value={reason} key={reason}>
                  {t(`trust.report.reason.${reason}`)}
                </option>
              ))}
            </select>
          </label>
          <label className="gw-trust-field">
            {t("safety.report.details")}
            <textarea name="details" maxLength={3000} />
          </label>
          <Button type="submit" isDisabled={busy}>
            {t("trust.report.send")}
          </Button>
          <a href="/guidelines">{t("trust.guidelines.title")}</a>
        </form>
      </details>
      {userId && (
        <details className="gw-trust-card">
          <summary>{t("safety.block.title", { name: name ?? "" })}</summary>
          <p>{t("safety.block.body")}</p>
          <Button
            isDisabled={busy}
            tone="danger"
            onPress={() => {
              void (async () => {
                setBusy(true);
                try {
                  const result = await actions.blockUserAction({ userId });
                  if (result.ok) {
                    setSuccess("trust.block.done");
                    router.refresh();
                  } else setError(result.errorKey);
                } catch {
                  setError("errors.generic");
                } finally {
                  setBusy(false);
                }
              })();
            }}
          >
            {t("trust.block.confirm")}
          </Button>
        </details>
      )}
      {error && (
        <p role="alert" className="gw-trust-error">
          {t(error)}
        </p>
      )}
      {success && <p role="status">{t(success)}</p>}
    </div>
  );
}
