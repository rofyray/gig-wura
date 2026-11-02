import { getDatabase } from "@gigwura/db";
import { jobEditorData } from "@gigwura/server/jobs/index";
import { ownedJob } from "@gigwura/server/jobs/common";
import { jobDraftFromRow } from "@gigwura/server/jobs/draft";
import { requireMode } from "@/server/auth/session";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { JobShell } from "@/components/jobs/shell";
import { JobEditor } from "@/components/jobs/bound";
export default async function EditJob({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requireMode("client"),
    { id } = await params,
    t = await getTranslations();
  const data = await getDatabase().transaction(async (tx) => ({
    job: await ownedJob(tx, user.id, id),
    ...(await jobEditorData(tx)),
  }));
  if (data.job.status !== "draft") notFound();
  return (
    <JobShell>
      <header className="job-heading">
        <h1>{t("jobs.post.title")}</h1>
      </header>
      <JobEditor
        userId={user.id}
        initialId={id}
        initialDraft={jobDraftFromRow(data.job)}
        taxonomy={data.taxonomy}
        templates={data.templates}
        minimum={data.config.limits.min_milestone_pesewas}
      />
    </JobShell>
  );
}
