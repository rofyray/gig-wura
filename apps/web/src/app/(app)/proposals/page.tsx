import Link from "next/link";
import { z } from "zod";
import { getTranslations } from "next-intl/server";
import { getDatabase } from "@gigwura/db";
import { myProposals } from "@gigwura/server/jobs/index";
import { jobConfig } from "@gigwura/server/jobs/common";
import { readPricing } from "@gigwura/server/proposals/pricing";
import { attachmentSchema } from "@gigwura/shared/schemas/common";
import { requireMode } from "@/server/auth/session";
import { JobShell } from "@/components/jobs/shell";
import { ProposalCard } from "@/components/proposals/bound";
export default async function MyProposals({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requireMode("freelancer"),
    query = await searchParams,
    t = await getTranslations();
  const tab = z
      .enum(["active", "shortlisted", "hired", "archived"])
      .catch("active")
      .parse(query.tab),
    page = z.coerce.number().int().min(1).max(10000).catch(1).parse(query.page);
  const { rows, config } = await getDatabase().transaction(async (tx) => ({
    rows: await myProposals(tx, user.id, tab, page),
    config: await jobConfig(tx),
  }));
  return (
    <JobShell>
      <header className="job-heading">
        <h1>{t("proposals.list.title")}</h1>
        <Link href="/jobs/find" className="job-link">
          {t("nav.findWork")}
        </Link>
      </header>
      <nav className="job-tabs" aria-label={t("proposals.list.title")}>
        {["active", "shortlisted", "hired", "archived"].map((v) => (
          <Link
            key={v}
            href={`/proposals?tab=${v}`}
            aria-current={tab === v ? "page" : undefined}
          >
            {t(`proposals.tabs.${v}`)}
          </Link>
        ))}
      </nav>
      {rows.length === 0 && (
        <p className="job-note">
          {t.rich("proposals.list.empty", {
            link: (chunks) => <Link href="/jobs/find">{chunks}</Link>,
          })}
        </p>
      )}
      {rows.map(({ proposal: p, title, jobStatus }) => (
        <ProposalCard
          key={p.id}
          proposal={{
            ...p,
            pricing: readPricing(p.pricing),
            attachments: z.array(attachmentSchema).parse(p.attachments),
          }}
          title={title}
          client={false}
          jobOpen={jobStatus === "open"}
          minimum={config.limits.min_milestone_pesewas}
          feeBps={config.platformFeeBps}
        />
      ))}
      {rows.length === 25 && (
        <Link
          className="job-link"
          href={`/proposals?tab=${tab}&page=${page + 1}`}
        >
          {t("common.action.showMore")}
        </Link>
      )}
    </JobShell>
  );
}
