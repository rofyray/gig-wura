import { getDatabase } from "@gigwura/db";
import { jobEditorData } from "@gigwura/server/jobs/index";
import { requireMode } from "@/server/auth/session";
import { getTranslations } from "next-intl/server";
import { JobShell } from "@/components/jobs/shell";
import { JobEditor } from "@/components/jobs/bound";
export default async function NewJob() {
  const user = await requireMode("client"),
    t = await getTranslations();
  const data = await getDatabase().transaction(jobEditorData);
  return (
    <JobShell>
      <header className="job-heading">
        <h1>{t("jobs.post.title")}</h1>
        <p>{t("jobs.post.subtitle")}</p>
      </header>
      <JobEditor
        userId={user.id}
        taxonomy={data.taxonomy}
        templates={data.templates}
        minimum={data.config.limits.min_milestone_pesewas}
      />
    </JobShell>
  );
}
