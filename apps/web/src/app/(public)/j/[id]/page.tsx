import { BoundReportBlockControls } from "@/components/trust/bound";
import { SafetyNote } from "@/components/trust/SafetyNote";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { getDatabase } from "@gigwura/db";
import {
  getAvailableJob,
  proposalEligibility,
} from "@gigwura/server/jobs/index";
import { formatGHS } from "@gigwura/shared/money";
import { getSessionUser } from "@/server/auth/session";
import { jobAttachmentList } from "@gigwura/server/jobs/queries";
import { AttachmentList } from "@/components/jobs/bound";
import { JobShell } from "@/components/jobs/shell";
import { ProposalForm } from "@/components/proposals/bound";
export default async function PublicJob({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params,
    t = await getTranslations(),
    user = await getSessionUser();
  const viewer = user?.status === "active" ? user : null;
  const job = await getAvailableJob(id, viewer?.id ?? null);
  if (!job) notFound();
  const eligibility = viewer
    ? await getDatabase().transaction((tx) =>
        proposalEligibility(tx, viewer.id, id),
      )
    : null;
  const attachments = viewer
    ? await getDatabase().transaction((tx) =>
        jobAttachmentList(tx, viewer.id, id),
      )
    : [];
  const reason = !eligibility?.approved
    ? "proposals.new.approvalRequired"
    : eligibility.existingId
      ? "proposals.new.existing"
      : job.proposalCount >= job.proposalCap
        ? "errors.proposal.capReached"
        : !job.invited && eligibility.remaining <= 0
          ? "errors.proposal.allowanceUsed"
          : undefined;
  return (
    <JobShell>
      <SafetyNote variant="job" />
      <header className="job-heading">
        <div className="job-meta">
          {job.invited && <strong>{t("jobs.detail.invited")}</strong>}
          {job.activeClient && <span>{t("jobs.feed.activeClient")}</span>}
          <span>{t(`jobs.post.contractType.${job.contractType}.label`)}</span>
        </div>
        <h1>{job.title}</h1>
        <p className="job-money">
          {formatGHS(job.budgetMinPesewas ?? 0)}
          {job.budgetKind === "range" && (
            <> / {formatGHS(job.budgetMaxPesewas ?? 0)}</>
          )}
        </p>
      </header>
      <div className="job-grid">
        <div className="job-stack">
          <section>
            <p className="job-description">{job.description}</p>
            <div className="job-meta">
              {job.skills.map((s) => (
                <span key={s}>{s}</span>
              ))}
            </div>
          </section>
          <AttachmentList files={attachments} />
          <hr />
          {viewer && eligibility ? (
            <ProposalForm
              jobId={id}
              contractType={job.contractType}
              budget={job.budgetMinPesewas ?? 0}
              minimum={eligibility.config.limits.min_milestone_pesewas}
              feeBps={eligibility.config.platformFeeBps}
              remaining={eligibility.remaining}
              {...(reason ? { disabledReason: reason } : {})}
            />
          ) : (
            <Link
              className="job-link"
              href={`/login?next=${encodeURIComponent(`/j/${id}`)}`}
            >
              {t("jobs.feed.signIn")}
            </Link>
          )}
        </div>
        <aside className="job-panel job-stack">
          <p>{t("jobs.detail.proposals", { count: job.proposalCount })}</p>
          {job.proposalCount >= job.proposalCap && (
            <p>{t("jobs.detail.capReached", { cap: job.proposalCap })}</p>
          )}
          {job.clientSnapshot && (
            <p>
              {t("jobs.detail.postedBy", {
                name: job.clientSnapshot.display_name,
                region: job.clientSnapshot.region
                  ? t(`common.region.${job.clientSnapshot.region}`)
                  : t("jobs.post.location.remote"),
              })}
            </p>
          )}
          <p>
            {t(`jobs.post.experience.${job.experienceLevel ?? "intermediate"}`)}
          </p>
          {job.languagePrefs.map((l) => (
            <span key={l}>{t(`common.language.${l}`)}</span>
          ))}
        </aside>
      </div>
      {viewer && <BoundReportBlockControls targetType="job" targetId={id} />}
    </JobShell>
  );
}
