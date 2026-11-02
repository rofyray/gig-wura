"use client";
import { useState, useTransition, useOptimistic } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { z } from "zod";
import { formatGHS, pesewas } from "@gigwura/shared/money";
import {
  offerTermsSchema,
  type ContractTerms,
} from "@gigwura/shared/schemas/contracts";
import type { ProposalInput } from "@gigwura/shared/schemas/marketplace";
import { decline_reason } from "@gigwura/shared/enums";
import { Button, Input, Textarea } from "@/ui/primitives";
import { MoneyInput } from "@/ui/MoneyInput";
import type {
  proposalAction as ProposalActionAction,
  sendProposalOffer as SendProposalOfferAction,
} from "@/server/proposals/actions";
import { AttachmentList } from "@/components/jobs/attachment-list";
import type {
  sendProposal as SendProposalAction,
  updateProposal as UpdateProposalAction,
} from "@/server/proposals/actions";
import type { downloadAttachment as DownloadAttachmentAction } from "@/server/jobs/attachments";
import { ProposalForm } from "./form";
type CardProposal = {
  id: string;
  jobId: string;
  status: string;
  coverLetter: string;
  timelineDays: number | null;
  declineReason: string | null;
  freelancerSnapshot: unknown;
  attachments: ProposalInput["attachments"];
  pricing: ProposalInput["pricing"];
};
export function ProposalCard({
  proposal,
  title,
  description,
  client,
  jobOpen,
  minimum,
  feeBps,
  proposalAction,
  sendProposalOffer,
  sendProposal,
  updateProposal,
  downloadAttachment,
}: {
  proposal: CardProposal;
  title: string;
  description?: string;
  client: boolean;
  jobOpen: boolean;
  minimum: number;
  feeBps: number;
  proposalAction: typeof ProposalActionAction;
  sendProposalOffer: typeof SendProposalOfferAction;
  sendProposal: typeof SendProposalAction;
  updateProposal: typeof UpdateProposalAction;
  downloadAttachment: typeof DownloadAttachmentAction;
}) {
  const t = useTranslations(),
    router = useRouter(),
    [pending, start] = useTransition(),
    [status, setStatus] = useOptimistic(proposal.status),
    [error, setError] = useState(""),
    [mode, setMode] = useState<"decline" | "offer" | "edit" | null>(null),
    [reason, setReason] = useState<(typeof decline_reason)[number]>("other"),
    [withdraw, setWithdraw] = useState(false),
    [sent, setSent] = useState(false);
  const freelancer = z
    .object({ display_name: z.string(), handle: z.string().optional() })
    .safeParse(proposal.freelancerSnapshot);
  const gross =
    proposal.pricing.kind === "monthly"
      ? proposal.pricing.amountPesewas
      : proposal.pricing.milestones.reduce((n, m) => n + m.amountPesewas, 0);
  const editable =
    jobOpen && ["submitted", "shortlisted"].includes(proposal.status);
  const initialTerms: ContractTerms =
    proposal.pricing.kind === "monthly"
      ? {
          type: "monthly",
          title: title.slice(0, 80),
          description: (description ?? proposal.coverLetter).slice(0, 2000),
          revisionsPerDelivery: 1,
          monthly: {
            amountPesewas: proposal.pricing.amountPesewas,
            deliverables: [title.slice(0, 120)],
            firstCycleStartDate: new Date().toISOString().slice(0, 10),
            noticeDays: 14,
          },
        }
      : {
          type: "milestones",
          title: title.slice(0, 80),
          description: (description ?? proposal.coverLetter).slice(0, 2000),
          revisionsPerDelivery: 1,
          milestones:
            proposal.pricing.milestones.length === 1 && gross >= minimum * 2
              ? [
                  {
                    title: t("proposals.new.pricing.split"),
                    amountPesewas: Math.floor(gross / 2),
                  },
                  {
                    title: t("proposals.new.pricing.milestones"),
                    amountPesewas: gross - Math.floor(gross / 2),
                  },
                ]
              : proposal.pricing.milestones.map((m) => ({
                  title: m.title.slice(0, 80),
                  amountPesewas: m.amountPesewas,
                })),
        };
  const [terms, setTerms] = useState<ContractTerms>(initialTerms);
  function act(intent: "shortlist" | "decline" | "withdraw" | "message") {
    setError("");
    start(async () => {
      if (intent !== "message")
        setStatus(
          intent === "shortlist"
            ? "shortlisted"
            : intent === "decline"
              ? "declined"
              : "withdrawn",
        );
      const result = await proposalAction({
        proposalId: proposal.id,
        intent,
        ...(intent === "decline" ? { reason } : {}),
      });
      if (!result.ok) setError(result.errorKey);
      else if ("conversationId" in result.data)
        router.push(`/messages/${result.data.conversationId}`);
      else {
        setMode(null);
        setWithdraw(false);
        router.refresh();
      }
    });
  }
  function offer() {
    setError("");
    if (!offerTermsSchema.safeParse(terms).success) {
      setError("errors.validation");
      return;
    }
    start(async () => {
      const result = await sendProposalOffer({
        proposalId: proposal.id,
        terms,
      });
      if (result.ok) {
        setMode(null);
        setSent(true);
        router.refresh();
      } else setError(result.errorKey);
    });
  }
  return (
    <article className="job-card">
      <div className="job-meta">
        <strong>
          {client
            ? freelancer.success
              ? freelancer.data.display_name
              : t("nav.profile")
            : title}
        </strong>
        <span>{t(`status.proposal.${status}`)}</span>
      </div>
      <p className="job-money">{formatGHS(gross)}</p>
      <p>{proposal.coverLetter}</p>
      <AttachmentList
        files={proposal.attachments}
        downloadAttachment={downloadAttachment}
      />
      <p>
        {t("common.label.deliveryDays", { count: proposal.timelineDays ?? 0 })}
      </p>
      {proposal.declineReason && (
        <p className="job-note">
          {t(`proposals.decline.${proposal.declineReason}`)}
        </p>
      )}
      {sent && <p role="status">{t("proposals.offer.sent")}</p>}
      {error && (
        <p role="alert" className="job-error">
          {t(error)}
        </p>
      )}
      <div className="job-actions">
        {client ? (
          <>
            {editable && proposal.status === "submitted" && (
              <Button
                tone="outline"
                isDisabled={pending}
                onPress={() => act("shortlist")}
              >
                {t("proposals.client.shortlist")}
              </Button>
            )}
            {editable && (
              <>
                <Button
                  tone="ghost"
                  isDisabled={pending}
                  onPress={() => setMode("decline")}
                >
                  {t("proposals.client.decline")}
                </Button>
                <Button isDisabled={pending} onPress={() => setMode("offer")}>
                  {t("proposals.client.hire")}
                </Button>
              </>
            )}
            <Button
              tone="outline"
              isDisabled={pending}
              onPress={() => act("message")}
            >
              {t("common.action.message")}
            </Button>
          </>
        ) : (
          editable && (
            <>
              <Button
                tone="outline"
                onPress={() => setMode(mode === "edit" ? null : "edit")}
              >
                {t("proposals.edit")}
              </Button>
              <Button tone="ghost" onPress={() => setWithdraw(true)}>
                {t("proposals.withdraw")}
              </Button>
            </>
          )
        )}
      </div>
      {withdraw && (
        <div className="job-note">
          <p>{t("proposals.withdrawConfirm")}</p>
          <Button
            tone="danger"
            isDisabled={pending}
            onPress={() => act("withdraw")}
          >
            {t("proposals.withdraw")}
          </Button>
          <Button tone="ghost" onPress={() => setWithdraw(false)}>
            {t("common.action.cancel")}
          </Button>
        </div>
      )}
      {mode === "edit" && (
        <ProposalForm
          sendProposal={sendProposal}
          updateProposal={updateProposal}
          jobId={proposal.jobId}
          contractType={proposal.pricing.kind}
          budget={gross}
          minimum={minimum}
          feeBps={feeBps}
          remaining={0}
          proposalId={proposal.id}
          initial={{
            jobId: proposal.jobId,
            coverLetter: proposal.coverLetter,
            pricing: proposal.pricing,
            timelineDays: proposal.timelineDays ?? 7,
            attachments: proposal.attachments,
          }}
        />
      )}
      {mode === "decline" && (
        <section className="job-panel job-stack">
          <h3>
            {t("proposals.client.declineTitle", {
              firstName: freelancer.success
                ? (freelancer.data.display_name.split(" ")[0] ?? "")
                : "",
            })}
          </h3>
          <p>{t("proposals.client.declineBody")}</p>
          <label className="job-label">
            {t("proposals.client.decline")}
            <select
              className="job-control"
              value={reason}
              onChange={(e) => setReason(e.target.value as typeof reason)}
            >
              {decline_reason.map((r) => (
                <option key={r} value={r}>
                  {t(`proposals.decline.${r}`)}
                </option>
              ))}
            </select>
          </label>
          <div className="job-actions">
            <Button isDisabled={pending} onPress={() => act("decline")}>
              {t("proposals.client.decline")}
            </Button>
            <Button tone="ghost" onPress={() => setMode(null)}>
              {t("common.action.cancel")}
            </Button>
          </div>
        </section>
      )}
      {mode === "offer" && (
        <section className="job-panel job-form">
          <h3>{t("proposals.offer.title")}</h3>
          <Input
            label={t("jobs.post.titleLabel")}
            value={terms.title}
            onChange={(title) => setTerms((v) => ({ ...v, title }))}
          />
          <Textarea
            label={t("jobs.post.description")}
            value={terms.description}
            onChange={(description) => setTerms((v) => ({ ...v, description }))}
          />
          {terms.type === "monthly" ? (
            <>
              <MoneyInput
                label={t("proposals.new.pricing.monthly")}
                value={pesewas(terms.monthly.amountPesewas)}
                onChange={(n) =>
                  setTerms((v) =>
                    v.type === "monthly"
                      ? {
                          ...v,
                          monthly: { ...v.monthly, amountPesewas: n ?? 0 },
                        }
                      : v,
                  )
                }
              />
              <label className="job-label">
                {t("jobs.post.startBy")}
                <input
                  className="job-control"
                  type="date"
                  value={terms.monthly.firstCycleStartDate}
                  onChange={(e) =>
                    setTerms((v) =>
                      v.type === "monthly"
                        ? {
                            ...v,
                            monthly: {
                              ...v.monthly,
                              firstCycleStartDate: e.target.value,
                            },
                          }
                        : v,
                    )
                  }
                />
              </label>
            </>
          ) : (
            terms.milestones.map((m, i) => (
              <div className="job-fields" key={i}>
                <Input
                  label={t("proposals.new.milestoneTitle")}
                  value={m.title}
                  onChange={(title) =>
                    setTerms((v) =>
                      v.type === "milestones"
                        ? {
                            ...v,
                            milestones: v.milestones.map((x, j) =>
                              i === j ? { ...x, title } : x,
                            ),
                          }
                        : v,
                    )
                  }
                />
                <MoneyInput
                  label={t("proposals.new.amount")}
                  value={pesewas(m.amountPesewas)}
                  onChange={(n) =>
                    setTerms((v) =>
                      v.type === "milestones"
                        ? {
                            ...v,
                            milestones: v.milestones.map((x, j) =>
                              i === j ? { ...x, amountPesewas: n ?? 0 } : x,
                            ),
                          }
                        : v,
                    )
                  }
                />
              </div>
            ))
          )}
          <div className="job-actions">
            <Button isDisabled={pending} onPress={() => void offer()}>
              {t("proposals.offer.send")}
            </Button>
            <Button tone="ghost" onPress={() => setMode(null)}>
              {t("common.action.cancel")}
            </Button>
          </div>
        </section>
      )}
    </article>
  );
}
