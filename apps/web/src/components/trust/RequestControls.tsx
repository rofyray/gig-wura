"use client";
import type { TrustActions } from "./types";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { formatGHS, toPesewas } from "@gigwura/shared/money";
import { requestReasons } from "@gigwura/shared/trust/reasons";
import { Button } from "@/ui/primitives";
export type RequestView = {
  id: string;
  type: string;
  status: string;
  requestedBy: string;
  note: string | null;
  respondBy: string;
  amountPesewas: number | null;
};
export function RequestControls({
  contractId,
  userId,
  isClient,
  milestones,
  requests,
  days,
  name,
  actions,
}: {
  contractId: string;
  userId: string;
  isClient: boolean;
  milestones: { id: string; title: string; held: number }[];
  requests: RequestView[];
  days: number;
  name: string;
  actions: TrustActions;
}) {
  const t = useTranslations(),
    router = useRouter(),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [status, setStatus] = useState("");
  async function run(
    work: () => Promise<{ ok: boolean; errorKey?: string }>,
    success = "trust.request.saved",
  ) {
    setBusy(true);
    setError("");
    try {
      const result = await work();
      if (result.ok) {
        setStatus(success);
        router.refresh();
      } else setError(result.errorKey ?? "errors.generic");
    } catch {
      setError("errors.generic");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="gw-trust-card">
      <h2>{t("trust.title")}</h2>
      {requests.map((r) => (
        <article key={r.id} className="gw-trust-review">
          <h3>{t(`trust.request.${r.status}`)}</h3>
          <p>{r.note}</p>
          {r.amountPesewas !== null && <p>{formatGHS(r.amountPesewas)}</p>}
          <p>
            {t("requests.respond.deadline", {
              date: new Intl.DateTimeFormat("en-GH", {
                dateStyle: "medium",
                timeZone: "Africa/Accra",
              }).format(new Date(r.respondBy)),
            })}
          </p>
          {r.status === "open" && (
            <p className="gw-trust-note">{t("trust.moneyStatus.held")}</p>
          )}
          {r.status === "open" && r.requestedBy === userId && (
            <Button
              tone="outline"
              isDisabled={busy}
              onPress={() =>
                void run(
                  () =>
                    actions.respondRequestAction({
                      requestId: r.id,
                      action: "withdraw",
                    }),
                  "trust.request.withdrawn",
                )
              }
            >
              {t("trust.request.withdraw")}
            </Button>
          )}
          {r.status === "open" && r.requestedBy !== userId && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const fd = new FormData(e.currentTarget),
                  action = e.nativeEvent.submitter?.getAttribute("value"),
                  note = formText(fd, "note");
                void run(() =>
                  actions.respondRequestAction({
                    requestId: r.id,
                    action,
                    ...(note ? { note } : {}),
                  }),
                );
              }}
            >
              <label>
                {t("requests.respond.declineNote", { name })}
                <textarea name="note" minLength={20} maxLength={1000} />
              </label>
              <div className="gw-trust-actions">
                <Button
                  name="action"
                  value="accept"
                  type="submit"
                  isDisabled={busy}
                >
                  {t("requests.respond.accept")}
                </Button>
                <Button
                  name="action"
                  value="decline"
                  type="submit"
                  tone="outline"
                  isDisabled={busy}
                >
                  {t("requests.respond.decline")}
                </Button>
              </div>
            </form>
          )}
          {r.status === "declined" && r.requestedBy === userId && (
            <Button
              tone="outline"
              isDisabled={busy}
              onPress={() =>
                void run(() =>
                  actions.escalateRequestAction({ requestId: r.id }),
                )
              }
            >
              {t("requests.escalate")}
            </Button>
          )}
        </article>
      ))}
      {(isClient && milestones.length > 0
        ? ["refund_milestone", "cancel_contract"]
        : ["cancel_contract"]
      ).map((type) => (
        <details key={type}>
          <summary>
            {t(
              type === "refund_milestone"
                ? "requests.refund.title"
                : "requests.cancel.title",
            )}
          </summary>
          <p>
            {t(
              type === "refund_milestone"
                ? "requests.refund.body"
                : "requests.cancel.body",
              { name, days },
            )}
          </p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const fd = new FormData(e.currentTarget);
              let amountPesewas: number | undefined;
              try {
                if (fd.get("amount"))
                  amountPesewas = toPesewas(formText(fd, "amount"));
              } catch {
                setError("errors.validation");
                return;
              }
              void run(() =>
                actions.createRequestAction({
                  contractId,
                  type,
                  reasonCode: fd.get("reasonCode"),
                  note: fd.get("note"),
                  ...(type === "refund_milestone"
                    ? {
                        milestoneId: fd.get("milestoneId"),
                        ...(amountPesewas !== undefined
                          ? { amountPesewas }
                          : {}),
                      }
                    : {}),
                }),
              );
            }}
          >
            {type === "refund_milestone" && (
              <>
                <label>
                  {t("trust.request.milestone")}
                  <select name="milestoneId">
                    {milestones.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.title} · {formatGHS(m.held)}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  {t("requests.refund.partial")}
                  <input
                    name="amount"
                    type="text"
                    inputMode="decimal"
                    pattern="[0-9]+(\.[0-9]{1,2})?"
                  />
                </label>
                <p className="gw-trust-muted">
                  {t("requests.refund.processingNote")}
                </p>
              </>
            )}
            <label>
              {t("requests.reason.label")}
              <select name="reasonCode">
                {requestReasons.map((reason) => (
                  <option key={reason} value={reason}>
                    {t(`requests.reason.${reason}`)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {t("requests.note")}
              <textarea name="note" required minLength={20} maxLength={1000} />
            </label>
            <p className="gw-trust-note">{t("trust.moneyStatus.held")}</p>
            <Button type="submit" isDisabled={busy}>
              {t("requests.send")}
            </Button>
          </form>
        </details>
      ))}
      {milestones.length > 0 && (
        <details>
          <summary>{t("disputes.open.title")}</summary>
          <p>{t("disputes.open.body", { days: 7 })}</p>
          <form
            onSubmit={(e) => {
              void (async () => {
                e.preventDefault();
                const fd = new FormData(e.currentTarget);
                setBusy(true);
                setError("");
                try {
                  const result = await actions.openDisputeAction({
                    contractId,
                    milestoneId: fd.get("milestoneId"),
                    reasonCode: fd.get("reasonCode"),
                    statement: fd.get("statement"),
                  });
                  if (result.ok) router.push(`/disputes/${result.data.id}`);
                  else setError(result.errorKey);
                } catch {
                  setError("errors.generic");
                } finally {
                  setBusy(false);
                }
              })();
            }}
          >
            <label>
              {t("trust.request.milestone")}
              <select name="milestoneId">
                {milestones.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.title} · {formatGHS(m.held)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {t("requests.reason.label")}
              <select name="reasonCode">
                {requestReasons.map((reason) => (
                  <option key={reason} value={reason}>
                    {t(`requests.reason.${reason}`)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {t("disputes.open.statement")}
              <textarea
                name="statement"
                required
                minLength={50}
                maxLength={3000}
              />
            </label>
            <Button type="submit" isDisabled={busy}>
              {t("disputes.open.cta")}
            </Button>
          </form>
        </details>
      )}
      {error && (
        <p role="alert" className="gw-trust-error">
          {t(error)}
        </p>
      )}
      {status && <p role="status">{t(status)}</p>}
    </section>
  );
}

function formText(data: FormData, key: string) {
  const value = data.get(key);
  return typeof value === "string" ? value : "";
}
