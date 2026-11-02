"use client";
import { useTranslations } from "next-intl";
import { formatGHS, pesewas } from "@gigwura/shared/money";
import { MoneyCard, Stamp } from "@/ui/signature";
import type { CheckoutState, FundingStatus } from "./checkout-controller";
export function confirmedState(
  status: FundingStatus,
): CheckoutState | "review" {
  if (status.paymentStatus === "success")
    return status.fundingApplied === true &&
      [
        "funded",
        "submitted",
        "revision_requested",
        "approved",
        "released",
      ].includes(status.milestoneState)
      ? "funded"
      : "review";
  if (["failed", "abandoned", "reversed"].includes(status.paymentStatus))
    return "failed";
  return "confirming";
}
export function PaymentState({
  state,
  amountPesewas,
  firstName,
}: {
  state: CheckoutState | "review";
  amountPesewas: number;
  firstName: string;
}) {
  const t = useTranslations();
  const title = ["review", "cancelled"].includes(state)
    ? "payments.title"
    : state === "funded"
      ? "securepay.funded.title"
      : state === "failed"
        ? "securepay.failed.title"
        : "securepay.confirming.title";
  return (
    <div
      className="pay-stack"
      role="status"
      aria-live="polite"
      data-payment-state={state}
    >
      <MoneyCard
        label={t(title)}
        amount={pesewas(amountPesewas)}
        confirming={[
          "confirming",
          "in_popup",
          "initializing",
          "still_confirming",
        ].includes(state)}
        {...(state === "funded"
          ? {
              stamp: (
                <Stamp
                  label={t("status.milestone.funded")}
                  ariaLabel={t("status.milestone.funded")}
                  tone="onDark"
                />
              ),
            }
          : {})}
      />
      <p>
        {state === "funded"
          ? t("securepay.funded.body", {
              amount: formatGHS(amountPesewas),
              firstName,
            })
          : state === "cancelled"
            ? t("securepay.cancelledPending")
            : state === "failed"
              ? t("securepay.unavailable")
              : state === "review"
                ? t("securepay.refunded")
                : t(
                    state === "still_confirming"
                      ? "securepay.confirming.slow"
                      : "securepay.confirming.body",
                  )}
      </p>
      {state !== "funded" && (
        <p className="pay-notice">{t("securepay.momoPinWarning")}</p>
      )}
    </div>
  );
}
