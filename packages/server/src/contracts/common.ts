import "server-only";
import { eq, sql } from "drizzle-orm";
import {
  contracts,
  milestones,
  users,
  contractActivity,
  type Transaction,
} from "@gigwura/db";
import { DomainError } from "@gigwura/shared/errors";
import type { ActivityType, ActorRole } from "@gigwura/shared/enums";
import { createContractConversation, postSystemMessage } from "../messaging";
import { clock } from "../clock";
import { z } from "zod";
export async function activeParticipant(
  tx: Transaction,
  actorId: string,
  c: typeof contracts.$inferSelect,
) {
  const role =
    actorId === c.clientId
      ? "client"
      : actorId === c.freelancerId
        ? "freelancer"
        : null;
  if (!role) throw new DomainError("FORBIDDEN");
  const [user] = await tx.select().from(users).where(eq(users.id, actorId));
  if (user?.status !== "active") throw new DomainError("SUSPENDED");
  return role;
}
/** P3 locks milestones before updating their contract. Lock every existing milestone
 * in sequence before the contract so terminal/cycle transitions follow that order. */
export async function lockContract(tx: Transaction, contractId: string) {
  const id = z.uuid().parse(contractId);
  const ms = await tx
    .select()
    .from(milestones)
    .where(eq(milestones.contractId, id))
    .orderBy(milestones.seq)
    .for("update");
  const [c] = await tx
    .select()
    .from(contracts)
    .where(eq(contracts.id, id))
    .for("update");
  if (!c) throw new DomainError("FORBIDDEN");
  // A cycle may have committed between our statement snapshot and contract lock.
  const current = await tx
    .select()
    .from(milestones)
    .where(eq(milestones.contractId, id))
    .orderBy(milestones.seq);
  if (current.length !== ms.length) throw new DomainError("ILLEGAL_TRANSITION");
  return { c, ms };
}
export async function lockWork(tx: Transaction, milestoneId: string) {
  const [ref] = await tx
    .select({ contractId: milestones.contractId })
    .from(milestones)
    .where(eq(milestones.id, z.uuid().parse(milestoneId)));
  if (!ref) throw new DomainError("FORBIDDEN");
  const result = await lockContract(tx, ref.contractId),
    m = result.ms.find((row) => row.id === milestoneId);
  if (!m) throw new DomainError("FORBIDDEN");
  return { ...result, m };
}
export async function addActivity(
  tx: Transaction,
  contractId: string,
  type: ActivityType,
  actor: { id?: string; role: ActorRole },
  payload: Record<string, string | number> = {},
) {
  await tx.insert(contractActivity).values({
    contractId,
    type,
    actorId: actor.id ?? null,
    actorRole: actor.role,
    payload,
    createdAt: sql`clock_timestamp()`,
  });
  await tx
    .update(contracts)
    .set({ updatedAt: clock.now() })
    .where(eq(contracts.id, contractId));
}
export async function contractMessage(
  tx: Transaction,
  contractId: string,
  type: ActivityType,
  params: Record<string, string> = {},
) {
  const conversation = await createContractConversation(tx, contractId);
  await postSystemMessage(tx, conversation.id, type, { contractId, ...params });
}
