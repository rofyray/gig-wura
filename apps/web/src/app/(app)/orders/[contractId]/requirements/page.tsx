import { z } from "zod";
import { redirect, notFound } from "next/navigation";
import { getSessionUser } from "@/server/auth/session";
import { getOrderRequirements } from "@gigwura/server/services/requirements";
import { DomainError } from "@gigwura/shared/errors";
import { submitServiceRequirementsAction } from "@/server/services/actions";
import { signContractUpload } from "@/server/messaging/uploads";
import { RequirementsForm } from "@/components/services/RequirementsForm";
export default async function RequirementsPage({
  params,
}: {
  params: Promise<{ contractId: string }>;
}) {
  const user = await getSessionUser();
  if (!user) redirect("/sign-in");
  const { contractId } = await params;
  if (!z.uuid().safeParse(contractId).success) notFound();
  let result;
  try {
    result = await getOrderRequirements(user.id, contractId);
  } catch (error) {
    if (error instanceof DomainError) notFound();
    throw error;
  }
  if (
    result.contract.state !== "awaiting_requirements" ||
    result.milestone.state !== "funded" ||
    !result.requirements.due_at
  )
    redirect(`/workroom/${contractId}`);
  return (
    <RequirementsForm
      contractId={contractId}
      title={result.contract.title}
      questions={result.requirements.questions}
      dueAt={result.requirements.due_at}
      submit={submitServiceRequirementsAction}
      sign={signContractUpload}
    />
  );
}
