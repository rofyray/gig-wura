"use client";
import { useContractActions } from "@/components/contracts/action-context";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { formatGHS } from "@gigwura/shared/money";
import type { AttachmentRef } from "@gigwura/shared/schemas/messaging";

import { FileUpload } from "./files";
export function DeliveryForm({
  milestoneId,
  contractId,
  checklist,
}: {
  milestoneId: string;
  contractId: string;
  checklist: { text: string; done: boolean }[];
}) {
  const { deliverAction } = useContractActions();

  const t = useTranslations(),
    router = useRouter(),
    [message, setMessage] = useState(""),
    [links, setLinks] = useState(""),
    [files, setFiles] = useState<AttachmentRef[]>([]),
    [uploading, setUploading] = useState(false),
    [checks, setChecks] = useState(checklist.map((item) => item.done)),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void (async () => {
          setBusy(true);
          setError("");
          try {
            const result = await deliverAction({
              milestoneId,
              message,
              files,
              links: links
                .split("\n")
                .map((s) => s.trim())
                .filter(Boolean),
              checklist: checks,
            });
            if (!result.ok) setError(result.errorKey);
            else {
              setMessage("");
              setFiles([]);
              router.refresh();
            }
          } catch {
            setError("errors.generic");
          } finally {
            setBusy(false);
          }
        })();
      }}
    >
      <h3>{t("delivery.submit.title")}</h3>
      <label>
        {t("delivery.submit.message")}
        <textarea
          required
          minLength={10}
          maxLength={2000}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
        />
      </label>
      <p className="workroom-meta">{t("delivery.submit.messageHint")}</p>
      <FileUpload
        contractId={contractId}
        files={files}
        onChange={setFiles}
        onBusyChange={setUploading}
      />
      <label>
        {t("delivery.submit.links")}
        <textarea value={links} onChange={(e) => setLinks(e.target.value)} />
      </label>
      {checklist.length > 0 && (
        <fieldset>
          <legend>{t("retainer.checklist")}</legend>
          {checklist.map((item, i) => (
            <label key={item.text}>
              <input
                type="checkbox"
                checked={checks[i] ?? false}
                onChange={(e) =>
                  setChecks((current) =>
                    current.map((done, index) =>
                      index === i ? e.target.checked : done,
                    ),
                  )
                }
              />
              {item.text}
            </label>
          ))}
        </fieldset>
      )}
      {error && (
        <p role="alert" className="workroom-error">
          {t(error)}
        </p>
      )}
      <button type="submit" disabled={busy || uploading}>
        {t("delivery.submit.cta")}
      </button>
    </form>
  );
}
export function ReviewDelivery({
  milestoneId,
  amount,
  name,
  revisionsLeft,
}: {
  milestoneId: string;
  amount: number;
  name: string;
  revisionsLeft: number;
}) {
  const { reviewAction } = useContractActions();

  const t = useTranslations(),
    router = useRouter(),
    [feedback, setFeedback] = useState(""),
    [mode, setMode] = useState<"approve" | "revise" | null>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  async function submit() {
    if (!mode) return;
    setBusy(true);
    setError("");
    try {
      const result = await reviewAction({
        milestoneId,
        intent: mode,
        feedback,
      });
      if (!result.ok) setError(result.errorKey);
      else {
        setMode(null);
        router.refresh();
      }
    } catch {
      setError("errors.generic");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div>
      <p>{t("delivery.review.revisionsLeft", { count: revisionsLeft })}</p>
      <div className="workroom-actions">
        <button type="button" onClick={() => setMode("approve")}>
          {t("delivery.review.approve", { amount: formatGHS(amount) })}
        </button>
        {revisionsLeft > 0 && (
          <button type="button" onClick={() => setMode("revise")}>
            {t("delivery.review.requestChanges")}
          </button>
        )}
      </div>
      {mode && (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          {mode === "approve" ? (
            <p>
              {t("delivery.review.approveConfirm", {
                amount: formatGHS(amount),
                name,
              })}
            </p>
          ) : (
            <label>
              {t("delivery.review.changesTitle")}
              <textarea
                required
                minLength={10}
                maxLength={2000}
                value={feedback}
                onChange={(e) => setFeedback(e.target.value)}
              />
            </label>
          )}
          <div className="workroom-actions">
            <button type="submit" disabled={busy}>
              {t(
                mode === "approve"
                  ? "common.action.confirm"
                  : "delivery.review.sendChanges",
              )}
            </button>
            <button type="button" onClick={() => setMode(null)}>
              {t("common.action.cancel")}
            </button>
          </div>
        </form>
      )}
      {error && (
        <p role="alert" className="workroom-error">
          {t(error)}
        </p>
      )}
    </div>
  );
}
export function Lifecycle({
  contractId,
  monthly,
  state,
}: {
  contractId: string;
  monthly: boolean;
  state: string;
}) {
  const { lifecycleAction } = useContractActions();

  const t = useTranslations(),
    router = useRouter(),
    [intent, setIntent] = useState<
      "end" | "pause" | "resume" | "cancel" | null
    >(null),
    [error, setError] = useState(""),
    [reason, setReason] = useState(""),
    [reasonCode, setReasonCode] = useState<
      "scope_changed" | "no_longer_needed" | "mutual" | "other"
    >("other"),
    [busy, setBusy] = useState(false);
  if (!["active", "paused", "awaiting_requirements"].includes(state))
    return null;
  return (
    <details className="workroom-panel">
      <summary>{t("contracts.end.title")}</summary>
      <div className="workroom-actions">
        <button type="button" onClick={() => setIntent("end")}>
          {t("contracts.end.cta")}
        </button>
        {monthly && (
          <>
            <button
              type="button"
              onClick={() => setIntent(state === "paused" ? "resume" : "pause")}
            >
              {t(state === "paused" ? "retainer.resume" : "retainer.pause.cta")}
            </button>
            <button type="button" onClick={() => setIntent("cancel")}>
              {t("retainer.cancel.cta")}
            </button>
          </>
        )}
      </div>
      {intent && (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void (async () => {
              setBusy(true);
              try {
                const result = await lifecycleAction({
                  contractId,
                  intent,
                  reason: reasonCode,
                  note: reason,
                });
                if (!result.ok) setError(result.errorKey);
                else {
                  setIntent(null);
                  router.refresh();
                }
              } catch {
                setError("errors.network");
              } finally {
                setBusy(false);
              }
            })();
          }}
        >
          <p>
            {t(
              intent === "end"
                ? "contracts.end.body"
                : intent === "pause"
                  ? "retainer.pause.body"
                  : "retainer.cancel.title",
            )}
          </p>
          {intent === "end" && (
            <div>
              <label>
                {t("contracts.end.reason")}
                <select
                  value={reasonCode}
                  onChange={(e) =>
                    setReasonCode(e.target.value as typeof reasonCode)
                  }
                >
                  {["scope_changed", "no_longer_needed", "mutual", "other"].map(
                    (code) => (
                      <option value={code} key={code}>
                        {t(`contracts.end.reasons.${code}`)}
                      </option>
                    ),
                  )}
                </select>
              </label>
              <label>
                {t("contracts.end.note")}
                <textarea
                  maxLength={1000}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                />
              </label>
            </div>
          )}
          <button type="submit" disabled={busy}>
            {t("common.action.confirm")}
          </button>
        </form>
      )}
      {error && (
        <p role="alert" className="workroom-error">
          {t(error)}
        </p>
      )}
    </details>
  );
}
