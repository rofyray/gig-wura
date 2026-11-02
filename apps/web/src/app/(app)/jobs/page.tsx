import Link from "next/link";
import { z } from "zod";
import { getDatabase } from "@gigwura/db";
import { myJobs } from "@gigwura/server/jobs/index";
import { requireMode } from "@/server/auth/session";
import { getTranslations } from "next-intl/server";
import { formatGHS } from "@gigwura/shared/money";
import { JobShell } from "@/components/jobs/shell";
import { InviteButton } from "@/components/jobs/bound";
export default async function MyJobs({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requireMode("client"),
    t = await getTranslations(),
    query = await searchParams;
  const page = z.coerce
      .number()
      .int()
      .min(1)
      .max(10000)
      .catch(1)
      .parse(query.page),
    invite = z.uuid().safeParse(query.invite);
  const rows = await getDatabase().transaction((tx) =>
    myJobs(tx, user.id, page),
  );
  return (
    <JobShell>
      <header className="job-heading">
        <h1>{t("nav.jobs")}</h1>
        <Link href="/jobs/new" className="job-link">
          {t("nav.postJob")}
        </Link>
      </header>
      {rows.length === 0 && (
        <section className="job-panel">
          <h2>{t("jobs.empty.client.title")}</h2>
          <p>{t("jobs.empty.client.body")}</p>
        </section>
      )}
      {rows.map((job) => (
        <article className="job-card" key={job.id}>
          <div className="job-meta">
            <span>{t(`status.job.${job.status}`)}</span>
            <span>
              {t("jobs.detail.proposals", { count: job.proposalCount })}
            </span>
          </div>
          <h2>
            <Link href={`/jobs/${job.id}`}>{job.title}</Link>
          </h2>
          <p className="job-money">{formatGHS(job.budgetMinPesewas ?? 0)}</p>
          {invite.success && job.status === "open" && (
            <InviteButton jobId={job.id} freelancerId={invite.data} />
          )}
        </article>
      ))}
      {rows.length === 25 && (
        <Link
          className="job-link"
          href={`/jobs?page=${page + 1}${invite.success ? `&invite=${invite.data}` : ""}`}
        >
          {t("common.action.showMore")}
        </Link>
      )}
    </JobShell>
  );
}
