import "server-only";
import { and, eq, or, sql } from "drizzle-orm";
import {
  conversations,
  contracts,
  getDatabase,
  type Database,
  type Transaction,
} from "@gigwura/db";
import { DomainError } from "@gigwura/shared/errors";
import { idSchema } from "@gigwura/shared/schemas/common";
import { z } from "zod";
const contextSchema = z.strictObject({
  jobId: idSchema.optional(),
  serviceId: idSchema.optional(),
  proposalId: idSchema.optional(),
  conciergeRequestId: idSchema.optional(),
});
export function sortedPair(a: string, b: string) {
  a = idSchema.parse(a).toLowerCase();
  b = idSchema.parse(b).toLowerCase();
  if (a === b) throw new DomainError("VALIDATION");
  return [a, b].sort() as [string, string];
}
export async function getOrCreatePairConversation(
  a: string,
  b: string,
  context?: z.infer<typeof contextSchema>,
  db: Database | Transaction = getDatabase(),
) {
  const [userA, userB] = sortedPair(a, b);
  const parsed =
    context === undefined ? undefined : contextSchema.parse(context);
  // DO UPDATE returns the winner of a concurrent INSERT without a visibility race.
  const [row] = await db
    .insert(conversations)
    .values({
      kind: "pair",
      userA,
      userB,
      context: parsed,
      hasContract: sql`exists(select 1 from ${contracts} where (${contracts.clientId}=${userA} and ${contracts.freelancerId}=${userB}) or (${contracts.clientId}=${userB} and ${contracts.freelancerId}=${userA}))`,
    })
    .onConflictDoUpdate({
      target: [conversations.kind, conversations.userA, conversations.userB],
      targetWhere: sql`kind='pair'`,
      set: {
        context: sql`coalesce(${conversations.context}, excluded.context)`,
      },
    })
    .returning();
  return row!;
}
export async function createContractConversation(
  tx: Transaction,
  contractId: string,
) {
  const [contract] = await tx
    .select()
    .from(contracts)
    .where(eq(contracts.id, idSchema.parse(contractId)));
  if (!contract) throw new DomainError("FORBIDDEN");
  const [userA, userB] = sortedPair(contract.clientId, contract.freelancerId);
  const [row] = await tx
    .insert(conversations)
    .values({ kind: "contract", userA, userB, contractId, hasContract: true })
    .onConflictDoUpdate({
      target: conversations.contractId,
      set: { hasContract: true },
    })
    .returning();
  await markPairHasContract(tx, userA, userB);
  return row!;
}
export async function getContractConversation(
  contractId: string,
  db: Database = getDatabase(),
) {
  return db.transaction((tx) => createContractConversation(tx, contractId));
}
export async function markPairHasContract(
  tx: Transaction,
  a: string,
  b: string,
) {
  const [userA, userB] = sortedPair(a, b);
  const [contract] = await tx
    .select({ id: contracts.id })
    .from(contracts)
    .where(
      or(
        and(eq(contracts.clientId, a), eq(contracts.freelancerId, b)),
        and(eq(contracts.clientId, b), eq(contracts.freelancerId, a)),
      ),
    )
    .limit(1);
  if (!contract) throw new DomainError("FORBIDDEN");
  await getOrCreatePairConversation(a, b, undefined, tx);
  await tx
    .update(conversations)
    .set({ hasContract: true })
    .where(
      and(
        eq(conversations.kind, "pair"),
        eq(conversations.userA, userA),
        eq(conversations.userB, userB),
      ),
    );
}
export async function setHasContract(
  a: string,
  b: string,
  db: Database = getDatabase(),
) {
  return db.transaction((tx) => markPairHasContract(tx, a, b));
}
export async function requireParticipant(
  tx: Database | Transaction,
  userId: string,
  conversationId: string,
  lock = false,
) {
  const query = tx
    .select()
    .from(conversations)
    .where(
      and(
        eq(conversations.id, idSchema.parse(conversationId)),
        or(eq(conversations.userA, userId), eq(conversations.userB, userId)),
      ),
    )
    .limit(1);
  const [row] = await (lock ? query.for("update") : query);
  if (!row) throw new DomainError("FORBIDDEN");
  return row;
}
