"use client";
import { SafetyNote } from "@/components/trust/SafetyNote";
import { useContractActions } from "@/components/contracts/action-context";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { toPesewas, formatGHS } from "@gigwura/shared/money";
import { fundingBreakdown, releaseBreakdown } from "@gigwura/shared/fees";

export function OfferComposer({
  clientId,
  freelancerId,
  conciergeRequestId,
  serviceId,
  proposalId,
  platformFeeBps,
  processingFeeBps,
  noticeDays,
}: {
  clientId: string;
  freelancerId: string;
  conciergeRequestId?: string;
  serviceId?: string;
  proposalId?: string;
  platformFeeBps: number;
  processingFeeBps: number;
  noticeDays: number;
}) {
  const { sendOfferAction } = useContractActions();

  const t = useTranslations(),
    router = useRouter(),
    [open, setOpen] = useState(false),
    [title, setTitle] = useState(""),
    [description, setDescription] = useState(""),
    [kind, setKind] = useState("split"),
    [amount, setAmount] = useState(""),
    [revisions, setRevisions] = useState(1),
    [deliverables, setDeliverables] = useState(""),
    [start, setStart] = useState(new Date().toISOString().slice(0, 10)),
    [rows, setRows] = useState([{ title: "", amount: "" }]),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  let amounts: number[] = [];
  try {
    const total = toPesewas(amount || "0");
    amounts =
      kind === "custom"
        ? rows.map((row) => toPesewas(row.amount || "0"))
        : kind === "split"
          ? [Math.floor(total / 2), total - Math.floor(total / 2)]
          : [total];
  } catch {
    /* Validation appears on submission. */
  }
  const totalCharged = amounts.reduce(
    (sum, price) =>
      sum + fundingBreakdown(price, processingFeeBps).totalCharged,
    0,
  );
  const toFreelancer = amounts.reduce(
    (sum, price) => sum + releaseBreakdown(price, platformFeeBps).toFreelancer,
    0,
  );
  async function submit() {
    setBusy(true);
    setError("");
    try {
      const base = { title, description, revisionsPerDelivery: revisions },
        parsed = toPesewas(amount || "0"),
        milestones =
          kind === "custom"
            ? rows.map((row) => ({
                title: row.title,
                amountPesewas: toPesewas(row.amount),
              }))
            : kind === "split"
              ? [
                  { title, amountPesewas: Math.floor(parsed / 2) },
                  { title, amountPesewas: parsed - Math.floor(parsed / 2) },
                ]
              : [{ title, amountPesewas: parsed }];
      const terms =
        kind === "monthly"
          ? {
              ...base,
              type: "monthly" as const,
              monthly: {
                amountPesewas: parsed,
                deliverables: deliverables
                  .split("\n")
                  .map((s) => s.trim())
                  .filter(Boolean),
                firstCycleStartDate: start,
                noticeDays,
              },
            }
          : { ...base, type: "milestones" as const, milestones };
      const source = proposalId
        ? { source: "proposal" as const, proposalId, terms }
        : conciergeRequestId
          ? {
              source: "concierge" as const,
              conciergeRequestId,
              clientId,
              freelancerId,
              terms,
            }
          : {
              source: "custom_offer" as const,
              clientId,
              ...(serviceId ? { serviceId } : {}),
              terms,
            };
      const result = await sendOfferAction(source);
      if (!result.ok) setError(result.errorKey);
      else {
        setOpen(false);
        router.refresh();
      }
    } catch {
      setError("errors.validation");
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      {open && <SafetyNote variant="offer" />}
      <button type="button" onClick={() => setOpen(!open)}>
        {t("offers.new.title")}
      </button>
      {open && (
        <form
          className="workroom-panel"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <label>
            {t("offers.new.titleLabel")}
            <input
              required
              minLength={5}
              maxLength={80}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </label>
          <label>
            {t("offers.new.description")}
            <textarea
              required
              minLength={20}
              maxLength={2000}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </label>
          <label>
            {t("offers.new.type")}
            <select value={kind} onChange={(e) => setKind(e.target.value)}>
              <option value="single">
                {t("services.editor.billing.one_off.label")}
              </option>
              <option value="split">{t("offers.new.defaultSplit")}</option>
              <option value="custom">{t("offers.new.milestones")}</option>
              <option value="monthly">{t("retainer.label")}</option>
            </select>
          </label>
          {kind === "custom" ? (
            rows.map((row, i) => (
              <div key={i} className="workroom-grid">
                <label>
                  {t("offers.new.titleLabel")}
                  <input
                    required
                    minLength={3}
                    value={row.title}
                    onChange={(e) =>
                      setRows(
                        rows.map((r, j) =>
                          j === i ? { ...r, title: e.target.value } : r,
                        ),
                      )
                    }
                  />
                </label>
                <label>
                  {t("contracts.summary.value")}
                  <input
                    required
                    inputMode="decimal"
                    value={row.amount}
                    onChange={(e) =>
                      setRows(
                        rows.map((r, j) =>
                          j === i ? { ...r, amount: e.target.value } : r,
                        ),
                      )
                    }
                  />
                </label>
              </div>
            ))
          ) : (
            <label>
              {t(
                kind === "monthly"
                  ? "offers.new.monthlyAmount"
                  : "contracts.summary.value",
              )}
              <input
                required
                inputMode="decimal"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </label>
          )}
          {kind === "custom" && rows.length < 6 && (
            <button
              type="button"
              onClick={() => setRows([...rows, { title: "", amount: "" }])}
            >
              {t("proposals.new.pricing.addMilestone")}
            </button>
          )}
          {kind === "monthly" && (
            <>
              <label>
                {t("offers.new.deliverables")}
                <textarea
                  required
                  value={deliverables}
                  onChange={(e) => setDeliverables(e.target.value)}
                />
              </label>
              <label>
                {t("offers.new.firstCycle")}
                <input
                  type="date"
                  required
                  value={start}
                  onChange={(e) => setStart(e.target.value)}
                />
              </label>
              <p>
                {t("offers.new.notice")}
                {" · "}
                {noticeDays}
              </p>
            </>
          )}
          <label>
            {t("offers.new.revisions")}
            <input
              type="number"
              min={0}
              max={5}
              value={revisions}
              onChange={(e) => setRevisions(Number(e.target.value))}
            />
          </label>
          <p>
            {t("securepay.pay.breakdown.total")}
            {" · "}
            {formatGHS(totalCharged)}
          </p>
          <p>
            {t("proposals.new.feePreview", {
              net: formatGHS(toFreelancer),
              feePercent: platformFeeBps / 100,
            })}
          </p>
          {error && (
            <p role="alert" className="workroom-error">
              {t(error)}
            </p>
          )}
          <button type="submit" disabled={busy}>
            {t("offers.new.send")}
          </button>
        </form>
      )}
    </>
  );
}
