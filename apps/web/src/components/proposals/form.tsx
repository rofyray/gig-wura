"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import type { ProposalInput } from "@gigwura/shared/schemas/marketplace";
import { proposalInputSchema } from "@gigwura/shared/schemas/marketplace";
import { formatGHS, pesewas, sumPesewas } from "@gigwura/shared/money";
import { releaseBreakdown } from "@gigwura/shared/fees";
import { Button, Input, Textarea } from "@/ui/primitives";
import { MoneyInput } from "@/ui/MoneyInput";
import type {
  sendProposal as SendProposalAction,
  updateProposal as UpdateProposalAction,
} from "@/server/proposals/actions";
import { JobAttachments } from "@/components/jobs/attachments";
export function ProposalForm({
  jobId,
  contractType,
  budget,
  minimum,
  feeBps,
  disabledReason,
  remaining,
  initial,
  proposalId,
  sendProposal,
  updateProposal,
}: {
  jobId: string;
  contractType: "milestones" | "monthly";
  budget: number;
  minimum: number;
  feeBps: number;
  disabledReason?: string;
  remaining: number;
  initial?: ProposalInput;
  proposalId?: string;
  sendProposal: typeof SendProposalAction;
  updateProposal: typeof UpdateProposalAction;
}) {
  const t = useTranslations(),
    router = useRouter();
  const [value, setValue] = useState<ProposalInput>(
    initial ?? {
      jobId,
      coverLetter: "",
      pricing:
        contractType === "monthly"
          ? { kind: "monthly", amountPesewas: Math.max(minimum, budget) }
          : {
              kind: "milestones",
              milestones: [
                {
                  title: t("proposals.new.pricing.split"),
                  amountPesewas: Math.max(minimum, Math.floor(budget / 2)),
                },
                {
                  title: t("proposals.new.pricing.milestones"),
                  amountPesewas: Math.max(
                    minimum,
                    budget - Math.floor(budget / 2),
                  ),
                },
              ],
            },
      timelineDays: 7,
      attachments: [],
    },
  );
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const amounts =
    value.pricing.kind === "monthly"
      ? [value.pricing.amountPesewas]
      : value.pricing.milestones.map((m) => m.amountPesewas);
  const resetDate = new Date();
  resetDate.setUTCMonth(resetDate.getUTCMonth() + 1, 1);
  resetDate.setUTCHours(0, 0, 0, 0);
  const resetLabel = new Intl.DateTimeFormat("en-GH", {
    dateStyle: "medium",
    timeZone: "Africa/Accra",
  }).format(resetDate);
  const net = sumPesewas(
    amounts.map((n) => releaseBreakdown(n, feeBps).toFreelancer),
  );
  async function submit() {
    const valid = proposalInputSchema.safeParse(value);
    if (!valid.success) {
      setError("errors.validation");
      return;
    }
    setBusy(true);
    const result = proposalId
      ? await updateProposal({ proposalId, proposal: value })
      : await sendProposal(value);
    setBusy(false);
    if (result.ok) {
      router.push("/proposals");
      router.refresh();
    } else setError(result.errorKey);
  }
  return (
    <form
      className="job-form"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <h2>{t(proposalId ? "proposals.edit" : "proposals.new.title")}</h2>
      <p>{t("proposals.new.free")}</p>
      {!proposalId && (
        <div>
          <p>{t("proposals.new.allowance", { count: remaining })}</p>
          <p className="job-muted">
            {t("proposals.new.allowanceReset", { date: resetLabel })}
          </p>
        </div>
      )}
      {disabledReason && <p className="job-note">{t(disabledReason)}</p>}
      <Textarea
        label={t("proposals.new.cover")}
        hint={t("proposals.new.coverHint")}
        value={value.coverLetter}
        onChange={(v) => setValue((p) => ({ ...p, coverLetter: v }))}
        maxLength={2000}
        isRequired
      />
      <p className="job-muted">
        {t("proposals.new.coverCount", { count: value.coverLetter.length })}
      </p>
      {value.pricing.kind === "monthly" ? (
        <MoneyInput
          label={t("proposals.new.pricing.monthly")}
          value={pesewas(value.pricing.amountPesewas)}
          onChange={(v) =>
            setValue((p) => ({
              ...p,
              pricing: { kind: "monthly", amountPesewas: v ?? 0 },
            }))
          }
        />
      ) : (
        <>
          <h3>{t("proposals.new.pricing.milestones")}</h3>
          {value.pricing.milestones.map((m, i) => (
            <div className="job-panel job-stack" key={i}>
              <Input
                label={t("proposals.new.milestoneTitle")}
                value={m.title}
                onChange={(title) =>
                  setValue((p) =>
                    p.pricing.kind === "milestones"
                      ? {
                          ...p,
                          pricing: {
                            ...p.pricing,
                            milestones: p.pricing.milestones.map((x, j) =>
                              j === i ? { ...x, title } : x,
                            ),
                          },
                        }
                      : p,
                  )
                }
              />
              <MoneyInput
                label={t("proposals.new.amount")}
                value={pesewas(m.amountPesewas)}
                onChange={(amount) =>
                  setValue((p) =>
                    p.pricing.kind === "milestones"
                      ? {
                          ...p,
                          pricing: {
                            ...p.pricing,
                            milestones: p.pricing.milestones.map((x, j) =>
                              j === i
                                ? { ...x, amountPesewas: amount ?? 0 }
                                : x,
                            ),
                          },
                        }
                      : p,
                  )
                }
              />
              {value.pricing.kind === "milestones" &&
                value.pricing.milestones.length > 1 && (
                  <Button
                    tone="ghost"
                    onPress={() =>
                      setValue((p) =>
                        p.pricing.kind === "milestones"
                          ? {
                              ...p,
                              pricing: {
                                ...p.pricing,
                                milestones: p.pricing.milestones.filter(
                                  (_, j) => j !== i,
                                ),
                              },
                            }
                          : p,
                      )
                    }
                  >
                    {t("common.action.remove")}
                  </Button>
                )}
            </div>
          ))}
          <Button
            tone="outline"
            isDisabled={value.pricing.milestones.length >= 6}
            onPress={() =>
              setValue((p) =>
                p.pricing.kind === "milestones"
                  ? {
                      ...p,
                      pricing: {
                        ...p.pricing,
                        milestones: [
                          ...p.pricing.milestones,
                          { title: "", amountPesewas: minimum },
                        ],
                      },
                    }
                  : p,
              )
            }
          >
            {t("proposals.new.pricing.addMilestone")}
          </Button>
        </>
      )}
      <p className="job-note">
        {t("proposals.new.feePreview", {
          net: formatGHS(net),
          feePercent: feeBps / 100,
        })}
      </p>
      <label className="job-label">
        {t("proposals.new.timeline")}
        <input
          className="job-control"
          type="number"
          min={1}
          max={3650}
          required
          value={value.timelineDays}
          onChange={(e) =>
            setValue((p) => ({ ...p, timelineDays: Number(e.target.value) }))
          }
        />
      </label>
      <JobAttachments
        jobId={jobId}
        value={value.attachments}
        onChange={(attachments) => setValue((p) => ({ ...p, attachments }))}
      />
      {error && (
        <p role="alert" className="job-error">
          {t(error)}
        </p>
      )}
      <Button type="submit" isDisabled={busy || !!disabledReason}>
        {t(proposalId ? "common.action.save" : "proposals.new.send")}
      </Button>
    </form>
  );
}
