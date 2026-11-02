"use client";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { fundingBreakdown, releaseBreakdown } from "@gigwura/shared/fees";
import { formatGHS } from "@gigwura/shared/money";
import { Button, Sheet } from "../../ui/primitives";
import "./securepay.css";
export type FeeBreakdownProps = {
  amountPesewas: number;
  processingFeeBps: number;
  platformFeeBps: number;
  title: string;
  firstName: string;
  autoApproveDays: number;
  variant?: "checkout" | "freelancer" | "compact";
};
export function FeeBreakdown({
  amountPesewas,
  processingFeeBps,
  platformFeeBps,
  title,
  firstName,
  autoApproveDays,
  variant = "checkout",
}: FeeBreakdownProps) {
  const t = useTranslations(),
    [open, setOpen] = useState(false);
  const funding = fundingBreakdown(amountPesewas, processingFeeBps),
    release = releaseBreakdown(amountPesewas, platformFeeBps);
  const freelancer = variant === "freelancer";
  return (
    <div className="pay-fees" data-variant={variant}>
      <dl>
        <div>
          <dt>{t("securepay.pay.breakdown.milestone", { title })}</dt>
          <dd>{formatGHS(amountPesewas)}</dd>
        </div>
        <div>
          <dt>
            {freelancer
              ? t("receipt.line.fee", { feePercent: platformFeeBps / 100 })
              : t("securepay.pay.breakdown.processing", {
                  processingPercent: processingFeeBps / 100,
                })}
          </dt>
          <dd>
            {freelancer
              ? `−${formatGHS(release.platformFee)}`
              : formatGHS(funding.processingFee)}
          </dd>
        </div>
        <div className="pay-total">
          <dt>
            {t(
              freelancer ? "receipt.line.net" : "securepay.pay.breakdown.total",
            )}
          </dt>
          <dd>
            {formatGHS(
              freelancer ? release.toFreelancer : funding.totalCharged,
            )}
          </dd>
        </div>
      </dl>
      <Button tone="ghost" onPress={() => setOpen(true)}>
        {t("securepay.explainer.title")}
      </Button>
      <Sheet
        title={t("securepay.explainer.title")}
        closeLabel={t("common.action.close")}
        isOpen={open}
        onOpenChange={setOpen}
      >
        <ol className="pay-explainer">
          {["step1", "step2", "step3", "step4"].map((step) => (
            <li key={step}>
              {t(`securepay.explainer.${step}`, { firstName })}
            </li>
          ))}
        </ol>
        <p>{t("securepay.explainer.autoApprove", { autoApproveDays })}</p>
      </Sheet>
    </div>
  );
}
