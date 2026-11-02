import { randomUUID } from "node:crypto";
import { z } from "zod";
import { redirect } from "next/navigation";
import { ServiceEditor } from "@/components/services/ServiceEditor";
import { editorData } from "@/server/services/queries";
import {
  saveServiceAction,
  submitServiceAction,
  removeServiceMediaAction,
} from "@/server/services/actions";
export default async function NewService({
  searchParams,
}: {
  searchParams: Promise<{ draft?: string }>;
}) {
  const query = await searchParams;
  if (!z.uuid().safeParse(query.draft).success)
    redirect(`/services/new?draft=${randomUUID()}`);
  const { user, taxonomy, config, row, draft } = await editorData(
    query.draft,
    true,
  );
  return (
    <ServiceEditor
      id={query.draft!}
      userId={user.id}
      initialUpdatedAt={row?.updatedAt.toISOString() ?? null}
      {...(draft ? { initial: draft, status: row.status } : {})}
      taxonomy={taxonomy}
      feeBps={config.platformFeeBps}
      minPrice={config.limits.min_milestone_pesewas}
      maxPrice={config.limits.max_milestone_pesewas}
      actions={{
        save: saveServiceAction,
        submit: submitServiceAction,
        removeMedia: removeServiceMediaAction,
      }}
    />
  );
}
