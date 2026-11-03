import "server-only";
import { and, eq } from "drizzle-orm";
import {
  contracts,
  milestones,
  users,
  contractActivity,
  getDatabase,
  type Transaction,
} from "@gigwura/db";
import { z } from "zod";
import { DomainError } from "@gigwura/shared/errors";
import { attachmentSchema } from "@gigwura/shared/schemas/common";
import { clock } from "../clock";
import { cancelTasks, type Task } from "../scheduler/queue";
import { notify } from "../notify";
import { createContractConversation, postSystemMessage } from "../messaging";
import { validateAttachments } from "../messaging/uploads";
import { refundMilestone } from "../securepay/refunds";
import { type ServiceConnection } from "./index";
import { effectiveWorkState, remainingHeld } from "../contracts/work-state";
import { addDays, orderRequirementsSchema } from "./order";
export const requirementAnswerSchema = z.strictObject({
  id: z.string().min(1).max(100),
  value: z.string().trim().max(4000).default(""),
  file: attachmentSchema.optional(),
});
export const submitRequirementsSchema = z.strictObject({
  contractId: z.uuid(),
  answers: z.array(requirementAnswerSchema).max(10),
});
export async function getOrderRequirements(
  userId: string,
  contractId: string,
  db: ServiceConnection = getDatabase(),
) {
  const [row] = await db
    .select({ contract: contracts, milestone: milestones })
    .from(contracts)
    .innerJoin(milestones, eq(milestones.id, contracts.currentMilestoneId))
    .innerJoin(users, and(eq(users.id, userId), eq(users.status, "active")))
    .where(
      and(
        eq(contracts.id, z.uuid().parse(contractId)),
        eq(contracts.clientId, userId),
      ),
    );
  if (!row || row.contract.source !== "service")
    throw new DomainError("FORBIDDEN");
  return {
    ...row,
    requirements: orderRequirementsSchema.parse(row.contract.requirements),
  };
}
export async function submitRequirements(
  clientId: string,
  contractId: string,
  answers: unknown,
  db: ServiceConnection = getDatabase(),
) {
  const value = submitRequirementsSchema.parse({ contractId, answers });
  return db.transaction(async (tx) => {
    const [reference] = await tx
      .select({ milestoneId: contracts.currentMilestoneId })
      .from(contracts)
      .where(
        and(
          eq(contracts.id, value.contractId),
          eq(contracts.clientId, clientId),
        ),
      );
    if (!reference?.milestoneId) throw new DomainError("FORBIDDEN");
    await tx
      .select()
      .from(milestones)
      .where(eq(milestones.id, reference.milestoneId))
      .for("update");
    const [contract] = await tx
      .select()
      .from(contracts)
      .where(
        and(
          eq(contracts.id, value.contractId),
          eq(contracts.clientId, clientId),
        ),
      )
      .for("update");
    const [client] = await tx
      .select()
      .from(users)
      .where(eq(users.id, clientId));
    if (
      !contract ||
      client?.status !== "active" ||
      contract.source !== "service"
    )
      throw new DomainError("FORBIDDEN");
    if (
      contract.currentMilestoneId !== reference.milestoneId ||
      contract.state !== "awaiting_requirements" ||
      !contract.currentMilestoneId
    )
      throw new DomainError("ILLEGAL_TRANSITION");
    const [milestone] = await tx
      .select()
      .from(milestones)
      .where(eq(milestones.id, contract.currentMilestoneId))
      .for("update");
    if (!milestone || (await effectiveWorkState(tx, milestone)) !== "funded")
      throw new DomainError("MILESTONE_NOT_FUNDABLE");
    const requirements = orderRequirementsSchema.parse(contract.requirements);
    if (
      !requirements.due_at ||
      Date.parse(requirements.due_at) <= clock.now().getTime()
    )
      throw new DomainError("ILLEGAL_TRANSITION");
    if (
      new Set(value.answers.map((a) => a.id)).size !== value.answers.length ||
      value.answers.some(
        (a) => !requirements.questions.some((q) => q.id === a.id),
      )
    )
      throw new DomainError("VALIDATION");
    for (const question of requirements.questions) {
      const answer = value.answers.find((a) => a.id === question.id);
      if (!answer || (!answer.value && !answer.file)) {
        if (question.required) throw new DomainError("VALIDATION");
        continue;
      }
      if (question.type === "file") {
        if (!answer.file || answer.value) throw new DomainError("VALIDATION");
        await validateAttachments(tx, clientId, contract.id, [answer.file]);
      } else if (
        answer.file ||
        (question.type === "choice" && !question.options.includes(answer.value))
      )
        throw new DomainError("VALIDATION");
    }
    const now = clock.now();
    await tx
      .update(contracts)
      .set({
        state: "active",
        startedAt: now,
        requirements: {
          ...requirements,
          answers: value.answers.map((a) => ({
            id: a.id,
            value: a.value,
            ...(a.file ? { file_path: a.file.path, file: a.file } : {}),
          })),
          submitted_at: now.toISOString(),
        },
      })
      .where(eq(contracts.id, contract.id));
    await tx
      .update(milestones)
      .set({
        dueDate: addDays(now, requirements.delivery_days)
          .toISOString()
          .slice(0, 10),
      })
      .where(eq(milestones.id, milestone.id));
    await cancelTasks(tx, "requirements_deadline", contract.id, {
      skipLocked: true,
    });
    await tx.insert(contractActivity).values({
      contractId: contract.id,
      type: "requirements_submitted",
      actorId: clientId,
      actorRole: "client",
      payload: { answerCount: value.answers.length },
    });
    const conversation = await createContractConversation(tx, contract.id);
    await postSystemMessage(tx, conversation.id, "requirements_submitted", {
      contractId: contract.id,
    });
    await notify(tx, contract.freelancerId, "contract_started", {
      contractId: contract.id,
      title: contract.title,
      name: client.displayName,
    });
    return { contractId: contract.id };
  });
}
/** L-CON adopts this handler together with the order service. seq2/5 remind; seq0 expires. */
export async function serviceRequirementsDeadline(task: Task, tx: Transaction) {
  const [reference] = await tx
    .select({ milestoneId: contracts.currentMilestoneId })
    .from(contracts)
    .where(eq(contracts.id, task.refId));
  if (!reference?.milestoneId) return;
  await tx
    .select()
    .from(milestones)
    .where(eq(milestones.id, reference.milestoneId))
    .for("update");
  const [contract] = await tx
    .select()
    .from(contracts)
    .where(eq(contracts.id, task.refId))
    .for("update");
  if (
    !contract ||
    contract.source !== "service" ||
    contract.currentMilestoneId !== reference.milestoneId ||
    contract.state !== "awaiting_requirements" ||
    !contract.currentMilestoneId
  )
    return;
  // A claimed task may survive skipLocked cancellation while a full refund
  // reserves the hold. Its processed callback owns final contract termination.
  if ((await remainingHeld(tx, contract.currentMilestoneId)) <= 0) return;
  const requirements = orderRequirementsSchema.parse(contract.requirements);
  if (!requirements.due_at) return;
  if (
    task.dedupeKey.endsWith(":0") &&
    Date.parse(requirements.due_at) <= clock.now().getTime()
  ) {
    await refundMilestone(tx, contract.currentMilestoneId, "remaining", {
      code: "requirements_deadline",
      requestedBy: null,
      requestId: contract.id,
    });
    await tx
      .update(contracts)
      .set({
        state: "cancelled",
        endedBy: "system",
        endReason: "requirements_deadline",
      })
      .where(eq(contracts.id, contract.id));
    await cancelTasks(tx, "requirements_deadline", contract.id, {
      skipLocked: true,
    });
  } else if (Date.parse(requirements.due_at) > clock.now().getTime())
    await notify(tx, contract.clientId, "requirements_needed", {
      contractId: contract.id,
      title: contract.title,
      date: requirements.due_at.slice(0, 10),
    });
}
