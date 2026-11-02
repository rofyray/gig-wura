import Link from "next/link";
import { z } from "zod";
import { getTranslations } from "next-intl/server";
import { getDatabase } from "@gigwura/db";
import { clientJob } from "@gigwura/server/jobs/index";
import { jobConfig } from "@gigwura/server/jobs/common";
import { readPricing } from "@gigwura/server/proposals/pricing";
import { attachmentSchema } from "@gigwura/shared/schemas/common";
import { requireMode } from "@/server/auth/session";
import { JobShell } from "@/components/jobs/shell";
import { AttachmentList, JobActions } from "@/components/jobs/bound";
import { ProposalCard } from "@/components/proposals/bound";
export default async function ClientJob({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requireMode("client"),
    { id } = await params,
    query = await searchParams,
    t = await getTranslations();
  const tab = z
      .enum(["all", "shortlisted", "declined"])
      .catch("all")
      .parse(query.tab),
    page = z.coerce.number().int().min(1).max(10000).catch(1).parse(query.page);
  const data = await getDatabase().transaction(async (tx) => ({
    ...(await clientJob(tx, user.id, id, tab, page)),
    config: await jobConfig(tx),
  }));
  return (
    <JobShell>
      <header className="job-heading">
        <p>{t(`status.job.${data.job.status}`)}</p>
        <h1>{data.job.title}</h1>
        <p className="job-description">{data.job.description}</p>
      </header>
      {data.job.status === "draft" && (
        <Link className="job-link" href={`/jobs/${id}/edit`}>
          {t("common.action.edit")}
        </Link>
      )}
      {data.job.status === "open" && <JobActions jobId={id} />}
      <p>
        <Link
          className="job-link"
          href={`/browse/talent?category=${encodeURIComponent(data.job.categoryId)}`}
        >
          {t("jobs.detail.invite")}
        </Link>
      </p>
      <AttachmentList
        files={z.array(attachmentSchema).parse(data.job.attachments)}
      />
      <h2>{t("jobs.detail.proposals", { count: data.job.proposalCount })}</h2>
      <nav className="job-tabs" aria-label={t("proposals.client.title")}>
        {["all", "shortlisted", "declined"].map((v) => (
          <Link
            key={v}
            href={`/jobs/${id}?tab=${v}`}
            aria-current={tab === v ? "page" : undefined}
          >
            {t(`proposals.tabs.${v}`)}
          </Link>
        ))}
      </nav>
      {data.proposals.map((p) => (
        <ProposalCard
          key={p.id}
          proposal={{
            ...p,
            pricing: readPricing(p.pricing),
            attachments: z.array(attachmentSchema).parse(p.attachments),
          }}
          title={data.job.title}
          description={data.job.description ?? ""}
          client
          jobOpen={data.job.status === "open"}
          minimum={data.config.limits.min_milestone_pesewas}
          feeBps={data.config.platformFeeBps}
        />
      ))}
      {data.proposals.length === 25 && (
        <Link
          className="job-link"
          href={`/jobs/${id}?tab=${tab}&page=${page + 1}`}
        >
          {t("common.action.showMore")}
        </Link>
      )}
    </JobShell>
  );
}
