import { z } from "zod";
import { notFound } from "next/navigation";
import { ServiceEditor } from "@/components/services/ServiceEditor";
import { editorData } from "@/server/services/queries";
import {
  saveServiceAction,
  submitServiceAction,
  removeServiceMediaAction,
} from "@/server/services/actions";
export default async function EditService({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const { user, taxonomy, config, draft, row } = await editorData(id);
  return (
    <ServiceEditor
      id={id}
      userId={user.id}
      initialUpdatedAt={row?.updatedAt.toISOString() ?? null}
      initial={draft!}
      status={row!.status}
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
