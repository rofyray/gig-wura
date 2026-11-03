"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { releaseBreakdown } from "@gigwura/shared/fees";
import { fromPesewas, toPesewas, sumPesewas } from "@gigwura/shared/money";
import { AmountCell, ConfirmMoneyAction } from "./primitives";
export function DisputePreview({
  id,
  amount,
  feeBps,
  processingFeePesewas,
  action,
}: {
  id: string;
  amount: number;
  feeBps: number;
  processingFeePesewas: number;
  action: (input: unknown) => Promise<{ ok: boolean; errorKey?: string }>;
}) {
  const t = useTranslations(),
    router = useRouter();
  const [freelancerText, setFreelancer] = useState(
    fromPesewas(Math.floor(amount / 2)),
  );
  const [clientText, setClient] = useState(
    fromPesewas(amount - Math.floor(amount / 2)),
  );
  const [refundFee, setRefundFee] = useState(false);
  const [rationale, setRationale] = useState("");
  const [reason, setReason] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false),
    [saved, setSaved] = useState(false);
  let allocation: { freelancer: number; client: number } | null = null;
  try {
    const freelancer = toPesewas(freelancerText),
      client = toPesewas(clientText);
    if (sumPesewas([freelancer, client]) === amount)
      allocation = { freelancer, client };
  } catch {
    /* Invalid input remains visible until corrected. */
  }
  const refundTooSmall =
    !!allocation &&
    allocation.client > 0 &&
    allocation.client < amount &&
    allocation.client < 1000;
  const breakdown =
    allocation && releaseBreakdown(allocation.freelancer, feeBps);
  const fee =
    refundFee && allocation && allocation.client > 0 ? processingFeePesewas : 0;
  function setSplit(value: number) {
    setFreelancer(fromPesewas(value));
    setClient(fromPesewas(amount - value));
    if (value === amount) setRefundFee(false);
  }
  function edit(value: string, party: "client" | "freelancer") {
    if (party === "client") setClient(value);
    else setFreelancer(value);
    try {
      const parsed = toPesewas(value);
      if (parsed <= amount) {
        if (party === "client") setFreelancer(fromPesewas(amount - parsed));
        else setClient(fromPesewas(amount - parsed));
        if (
          (party === "client" && parsed === 0) ||
          (party === "freelancer" && parsed === amount)
        )
          setRefundFee(false);
      }
    } catch {
      /* Show the entered value and prevent submission. */
    }
  }
  if (saved) return <p role="status">{t("admin.operations.saved")}</p>;
  return (
    <section className="admin-review-form">
      <h3>{t("admin.operations.split")}</h3>
      <fieldset className="admin-stack" disabled={busy}>
        <div className="admin-tools">
          <button
            type="button"
            className="gw-button"
            onClick={() => setSplit(amount)}
          >
            {t("admin.trust.releaseFull")}
          </button>
          <button
            type="button"
            className="gw-button"
            onClick={() => setSplit(0)}
          >
            {t("admin.trust.refundFull")}
          </button>
          <button
            type="button"
            className="gw-button"
            onClick={() => setSplit(Math.floor(amount / 2))}
          >
            {t("admin.trust.split")}
          </button>
        </div>
        <label className="gw-field">
          {t("admin.operations.freelancerGross")}
          <input
            type="range"
            min={0}
            max={amount}
            step={1}
            value={allocation?.freelancer ?? 0}
            onChange={(event) => setSplit(Number(event.target.value))}
            aria-label={t("admin.operations.split")}
          />
          <input
            className="gw-input"
            inputMode="decimal"
            aria-label={t("admin.operations.freelancerGross")}
            value={freelancerText}
            onChange={(event) => edit(event.target.value, "freelancer")}
          />
        </label>
        <label className="gw-field">
          {t("admin.operations.clientRefund")}
          <input
            className="gw-input"
            inputMode="decimal"
            value={clientText}
            onChange={(event) => edit(event.target.value, "client")}
          />
        </label>
        {!allocation && (
          <p role="alert">{t("admin.trust.allocationInvalid")}</p>
        )}
        {refundTooSmall && <p role="alert">{t("admin.trust.refundMinimum")}</p>}
        <label className="admin-checkbox">
          <input
            type="checkbox"
            checked={refundFee}
            disabled={
              !allocation ||
              allocation.client === 0 ||
              processingFeePesewas === 0
            }
            onChange={(event) => setRefundFee(event.target.checked)}
          />
          {t("admin.operations.refundProcessingFee")}
        </label>
        {allocation && breakdown && (
          <dl>
            <dt>{t("admin.operations.freelancerNet")}</dt>
            <dd>
              <AmountCell amount={breakdown.toFreelancer} />
            </dd>
            <dt>{t("admin.operations.platformFee")}</dt>
            <dd>
              <AmountCell amount={breakdown.platformFee} />
            </dd>
            <dt>{t("admin.operations.clientRefund")}</dt>
            <dd>
              <AmountCell amount={allocation.client} />
            </dd>
            <dt>{t("admin.trust.processingFee")}</dt>
            <dd>
              <AmountCell amount={fee} />
            </dd>
            <dt>{t("admin.trust.clientTotal")}</dt>
            <dd>
              <AmountCell amount={sumPesewas([allocation.client, fee])} />
            </dd>
          </dl>
        )}
        <label className="gw-field">
          {t("admin.operations.rationale")}
          <textarea
            className="gw-input"
            value={rationale}
            onChange={(event) => setRationale(event.target.value)}
            minLength={50}
            maxLength={4000}
            required
          />
        </label>
        <label className="gw-field">
          {t("admin.operations.reason")}
          <textarea
            className="gw-input"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            minLength={10}
            maxLength={2000}
            required
          />
        </label>
      </fieldset>
      <p>{t("admin.operations.irreversible")}</p>
      <ConfirmMoneyAction
        amount={amount}
        onConfirm={async (confirmation) => {
          if (!allocation) {
            setMessage("admin.trust.allocationInvalid");
            return;
          }
          if (refundTooSmall) {
            setMessage("admin.trust.refundMinimum");
            return;
          }
          if (rationale.trim().length < 50) {
            setMessage("admin.trust.rationaleRequired");
            return;
          }
          if (reason.trim().length < 10) {
            setMessage("admin.operations.reasonRequired");
            return;
          }
          setBusy(true);
          setMessage(null);
          try {
            const result = await action({
              id,
              freelancerAmountPesewas: allocation.freelancer,
              clientAmountPesewas: allocation.client,
              refundProcessingFee:
                refundFee && allocation.client > 0 && processingFeePesewas > 0,
              rationale: rationale.trim(),
              reason: reason.trim(),
              confirmation,
            });
            if (result.ok) {
              setSaved(true);
              router.refresh();
            } else setMessage(result.errorKey ?? "errors.generic");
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
