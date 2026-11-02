"use client";
import { useContractActions } from "@/components/contracts/action-context";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { CheckoutSheet } from "@/components/securepay/CheckoutSheet";

import { useMilestoneRow } from "@/hooks/useMilestoneRow";
export function Funding({
  milestoneId,
  contractId,
  amountPesewas,
  processingFeeBps,
  platformFeeBps,
  title,
  firstName,
  autoApproveDays,
  state,
}: {
  milestoneId: string;
  contractId: string;
  amountPesewas: number;
  processingFeeBps: number;
  platformFeeBps: number;
  title: string;
  firstName: string;
  autoApproveDays: number;
  state: string;
}) {
  const { fundMilestoneAction, cancelFundingAction } = useContractActions();

  const t = useTranslations(),
    router = useRouter(),
    [open, setOpen] = useState(false),
    live = useMilestoneRow(milestoneId);
  useEffect(() => {
    if (live.milestone && live.milestone.state !== state) router.refresh();
  }, [live.milestone, state, router]);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        {t("workroom.milestone.payNow")}
      </button>
      <CheckoutSheet
        milestoneId={milestoneId}
        contractId={contractId}
        amountPesewas={amountPesewas}
        processingFeeBps={processingFeeBps}
        platformFeeBps={platformFeeBps}
        title={title}
        firstName={firstName}
        autoApproveDays={autoApproveDays}
        isOpen={open}
        onOpenChange={setOpen}
        fundMilestoneAction={fundMilestoneAction}
        cancelFundingAction={cancelFundingAction}
      />
    </>
  );
}
export function MilestoneWatcher({
  milestoneId,
  state,
}: {
  milestoneId: string;
  state: string;
}) {
  const router = useRouter(),
    live = useMilestoneRow(milestoneId);
  useEffect(() => {
    if (live.milestone && live.milestone.state !== state) router.refresh();
  }, [live.milestone, state, router]);
  return null;
}
