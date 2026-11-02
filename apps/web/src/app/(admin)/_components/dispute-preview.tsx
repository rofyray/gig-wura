"use client";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { releaseBreakdown } from "@gigwura/shared/fees";
import { fromPesewas, toPesewas } from "@gigwura/shared/money";
import { AmountCell } from "./primitives";
export function DisputePreview({
  amount,
  feeBps,
}: {
  amount: number;
  feeBps: number;
}) {
  const t = useTranslations("admin.operations"),
    [freelancer, setFreelancer] = useState(Math.floor(amount / 2));
  const breakdown = releaseBreakdown(freelancer, feeBps),
    refund = amount - freelancer;
  return (
    <section className="admin-review-form">
      <h3>{t("split")}</h3>
      <label className="gw-field">
        {t("freelancerGross")}
        <input
          type="range"
          min={0}
          max={amount}
          step={1}
          value={freelancer}
          onChange={(event) => setFreelancer(Number(event.target.value))}
        />
        <input
          className="gw-input"
          inputMode="decimal"
          aria-label={t("freelancerGross")}
          value={fromPesewas(freelancer)}
          onChange={(event) => {
            try {
              const value = toPesewas(event.target.value);
              if (value <= amount) setFreelancer(value);
            } catch {
              /* Keep the last valid split. */
            }
          }}
        />
      </label>
      <label className="gw-field">
        {t("clientRefund")}
        <input
          className="gw-input"
          inputMode="decimal"
          value={fromPesewas(refund)}
          onChange={(event) => {
            try {
              const value = toPesewas(event.target.value);
              if (value <= amount) setFreelancer(amount - value);
            } catch {
              /* Keep the last valid split. */
            }
          }}
        />
      </label>
      <dl>
        <dt>{t("freelancerNet")}</dt>
        <dd>
          <AmountCell amount={breakdown.toFreelancer} />
        </dd>
        <dt>{t("platformFee")}</dt>
        <dd>
          <AmountCell amount={breakdown.platformFee} />
        </dd>
        <dt>{t("clientRefund")}</dt>
        <dd>
          <AmountCell amount={refund} />
        </dd>
      </dl>
      <p>{t("unavailable")}</p>
    </section>
  );
}
