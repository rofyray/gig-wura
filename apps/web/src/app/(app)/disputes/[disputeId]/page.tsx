import { redirect, notFound } from "next/navigation";
import { z } from "zod";
import { getSessionUser } from "@/server/auth/session";
import { getDispute, disputeMetadata } from "@gigwura/server/disputes/index";
import { attachmentSchema } from "@gigwura/shared/schemas/common";
import { trustActions } from "@/server/trust/bindings";
import { DisputePanel } from "@/components/disputes/DisputePanel";
import { DomainError } from "@gigwura/shared/errors";
export default async function DisputePage({
  params,
}: {
  params: Promise<{ disputeId: string }>;
}) {
  const { disputeId } = await params,
    user = await getSessionUser();
  if (!user) redirect("/sign-in");
  if (user.status === "suspended") redirect("/account/suspended");
  if (!z.uuid().safeParse(disputeId).success) notFound();
  let result;
  try {
    result = await getDispute(user.id, disputeId);
  } catch (error) {
    if (error instanceof DomainError && error.code === "FORBIDDEN") notFound();
    throw error;
  }
  const { dispute: d, contract: c } = result;
  const evidence = z
    .array(
      z.object({
        kind: z.string().default("extra"),
        userId: z.string(),
        statement: z.string(),
        files: z.array(attachmentSchema),
      }),
    )
    .parse(d.evidence);
  const response = z
    .object({
      statement: z.string().optional(),
      evidence: z.array(attachmentSchema).optional(),
      note: z.string().optional(),
    })
    .nullable()
    .parse(d.response);
  const decision = z
    .object({
      rationale: z.string(),
      to_freelancer_pesewas: z.number(),
      to_client_pesewas: z.number(),
    })
    .nullable()
    .parse(d.decision);
  return (
    <DisputePanel
      actions={trustActions}
      dispute={{
        id: d.id,
        contractId: c.id,
        title: c.title,
        state: d.state,
        statement: d.statement,
        targetDecisionAt: d.targetDecisionAt.toISOString(),
        respondBy:
          disputeMetadata(d.response).respondBy ?? d.createdAt.toISOString(),
        amount: d.amountPesewas,
        response,
        evidence,
        decision,
        isOpener: user.id === d.openedBy,
        userId: user.id,
      }}
    />
  );
}
