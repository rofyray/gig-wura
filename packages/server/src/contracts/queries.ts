import "server-only";
import { and, desc, eq, inArray, sql, or } from "drizzle-orm";
import {
  contracts,
  milestones,
  deliveries,
  receipts,
  offers,
  users,
  contractActivity,
  contractRequests,
  conversations,
  messages,
  getDatabase,
  type Database,
  type Transaction,
} from "@gigwura/db";
import { unionAll } from "drizzle-orm/pg-core";
import { attachmentSchema } from "@gigwura/shared/schemas/common";
import { z } from "zod";
import { DomainError } from "@gigwura/shared/errors";
import { fundingBreakdown, releaseBreakdown } from "@gigwura/shared/fees";
import { contract_state } from "@gigwura/shared/enums";
import { clock } from "../clock";
import { effectiveWorkState, remainingHeld } from "./work-state";
import { availableActions } from "./states";
const optionsSchema = z.object({
  role: z.enum(["client", "freelancer"]).optional(),
  state: z.enum(contract_state).optional(),
  cursor: z.uuid().optional(),
});
export async function listMyContracts(
  uid: string,
  raw: z.input<typeof optionsSchema> = {},
  db: Database | Transaction = getDatabase(),
) {
  const options = optionsSchema.parse(raw),
    role =
      options.role === "client"
        ? eq(contracts.clientId, uid)
        : options.role === "freelancer"
          ? eq(contracts.freelancerId, uid)
          : or(eq(contracts.clientId, uid), eq(contracts.freelancerId, uid));
  const rows = await db
    .select()
    .from(contracts)
    .where(
      and(
        role,
        options.state ? eq(contracts.state, options.state) : undefined,
        options.cursor
          ? sql`(${contracts.updatedAt}, ${contracts.id}) < (select updated_at,id from contracts where id=${options.cursor})`
          : undefined,
      ),
    )
    .orderBy(desc(contracts.updatedAt), desc(contracts.id))
    .limit(26);
  return {
    items: rows.slice(0, 25),
    nextCursor: rows.length > 25 ? rows[24]!.id : null,
  };
}
export async function getContractHeader(
  uid: string,
  contractId: string,
  db: Database | Transaction = getDatabase(),
) {
  const [contract] = await db
    .select()
    .from(contracts)
    .where(
      and(
        eq(contracts.id, z.uuid().parse(contractId)),
        or(eq(contracts.clientId, uid), eq(contracts.freelancerId, uid)),
      ),
    );
  if (!contract) throw new DomainError("FORBIDDEN");
  const [counterpart] = await db
    .select({ id: users.id, displayName: users.displayName })
    .from(users)
    .where(
      eq(
        users.id,
        uid === contract.clientId ? contract.freelancerId : contract.clientId,
      ),
    );
  const [conversation] = await db
    .select({ id: conversations.id })
    .from(conversations)
    .where(eq(conversations.contractId, contractId));
  const [currentMilestone] = contract.currentMilestoneId
    ? await db
        .select({ id: milestones.id, state: milestones.state })
        .from(milestones)
        .where(eq(milestones.id, contract.currentMilestoneId))
    : [];
  return {
    contract,
    currentMilestone: currentMilestone
      ? {
          ...currentMilestone,
          state: await effectiveWorkState(db, currentMilestone),
        }
      : null,
    counterpart: counterpart!,
    role:
      uid === contract.clientId ? ("client" as const) : ("freelancer" as const),
    conversationId: conversation?.id ?? null,
  };
}
export async function getContractView(
  uid: string,
  contractId: string,
  db: Database | Transaction = getDatabase(),
) {
  const header = await getContractHeader(uid, contractId, db),
    c = header.contract;
  const rows = await db
    .select()
    .from(milestones)
    .where(eq(milestones.contractId, c.id))
    .orderBy(milestones.seq);
  const history = await db
    .selectDistinctOn([deliveries.milestoneId])
    .from(deliveries)
    .where(eq(deliveries.contractId, c.id))
    .orderBy(
      deliveries.milestoneId,
      desc(deliveries.createdAt),
      desc(deliveries.id),
    );
  const receiptRows = await db
    .select()
    .from(receipts)
    .where(and(eq(receipts.contractId, c.id), eq(receipts.userId, uid)))
    .orderBy(desc(receipts.issuedAt));
  return {
    ...header,
    milestones: await Promise.all(
      rows.map(async (m) => {
        const workState = await effectiveWorkState(db, m),
          held = await remainingHeld(db, m.id),
          priorFee = m.platformFeePesewas ?? 0,
          priorGross = (m.releasedToFreelancerPesewas ?? 0) + priorFee;
        return {
          ...m,
          workState,
          approvalToFreelancerPesewas:
            held -
            (releaseBreakdown(priorGross + held, c.platformFeeBps).platformFee -
              priorFee),
          funding: fundingBreakdown(m.amountPesewas, c.processingFeeBps),
          release: releaseBreakdown(m.amountPesewas, c.platformFeeBps),
          receiptId:
            receiptRows.find(
              (r) => r.paymentId === m.paymentId && r.kind === "payment",
            )?.id ?? null,
          latestDelivery: history.find((d) => d.milestoneId === m.id) ?? null,
          availableActions: availableActions(
            c,
            { ...m, state: workState },
            header.role,
          ),
        };
      }),
    ),
  };
}
export async function getContractTab(
  uid: string,
  contractId: string,
  tab: "deliveries" | "activity" | "files",
  cursor?: string,
  db: Database | Transaction = getDatabase(),
) {
  await getContractHeader(uid, contractId, db);
  if (cursor) z.uuid().parse(cursor);
  if (tab === "activity") {
    const rows = await db
      .select()
      .from(contractActivity)
      .where(
        and(
          eq(contractActivity.contractId, contractId),
          cursor
            ? sql`(${contractActivity.createdAt}, ${contractActivity.id}) < (select created_at,id from contract_activity where id=${cursor} and contract_id=${contractId})`
            : undefined,
        ),
      )
      .orderBy(desc(contractActivity.createdAt), desc(contractActivity.id))
      .limit(26);
    return {
      kind: "activity" as const,
      items: rows.slice(0, 25),
      nextCursor: rows.length > 25 ? rows[24]!.id : null,
    };
  }
  const rows = await db
    .select()
    .from(deliveries)
    .where(
      and(
        eq(deliveries.contractId, contractId),
        cursor
          ? sql`(${deliveries.createdAt}, ${deliveries.id}) < (select created_at,id from deliveries where id=${cursor} and contract_id=${contractId})`
          : undefined,
      ),
    )
    .orderBy(desc(deliveries.createdAt), desc(deliveries.id))
    .limit(26);
  return {
    kind: "deliveries" as const,
    items: rows.slice(0, 25),
    nextCursor: rows.length > 25 ? rows[24]!.id : null,
  };
}
export async function listNeedsYou(
  uid: string,
  db: Database | Transaction = getDatabase(),
  mode?: "client" | "freelancer",
) {
  const work = await db
    .select({ c: contracts, m: milestones })
    .from(contracts)
    .innerJoin(milestones, eq(milestones.contractId, contracts.id))
    .where(
      and(
        mode === "client"
          ? eq(contracts.clientId, uid)
          : mode === "freelancer"
            ? eq(contracts.freelancerId, uid)
            : or(eq(contracts.clientId, uid), eq(contracts.freelancerId, uid)),
        inArray(contracts.state, ["active", "paused", "awaiting_requirements"]),
      ),
    )
    .orderBy(contracts.updatedAt)
    .limit(100);
  const workItems = (
    await Promise.all(
      work.map(async ({ c, m }) =>
        availableActions(
          c,
          { ...m, state: await effectiveWorkState(db, m) },
          c.clientId === uid ? "client" : "freelancer",
        )
          .filter((action) =>
            ["requirements", "fund", "deliver", "approve"].includes(action),
          )
          .map((action) => ({
            id: `${m.id}:${action}`,
            kind: action,
            title: m.title,
            href: `/workroom/${c.id}?tab=${action === "requirements" ? "requirements" : action === "fund" ? "milestones" : "deliveries"}`,
          })),
      ),
    )
  ).flat();
  const sent = await db
    .select()
    .from(offers)
    .where(
      and(
        eq(offers.status, "sent"),
        mode === "client"
          ? and(eq(offers.clientId, uid), eq(offers.createdBy, "freelancer"))
          : mode === "freelancer"
            ? and(eq(offers.freelancerId, uid), eq(offers.createdBy, "client"))
            : or(
                and(
                  eq(offers.clientId, uid),
                  eq(offers.createdBy, "freelancer"),
                ),
                and(
                  eq(offers.freelancerId, uid),
                  eq(offers.createdBy, "client"),
                ),
              ),
      ),
    )
    .limit(25);
  const requests = await db
    .select()
    .from(contractRequests)
    .innerJoin(contracts, eq(contracts.id, contractRequests.contractId))
    .where(
      and(
        eq(contractRequests.status, "open"),
        mode === "client"
          ? eq(contracts.clientId, uid)
          : mode === "freelancer"
            ? eq(contracts.freelancerId, uid)
            : or(eq(contracts.clientId, uid), eq(contracts.freelancerId, uid)),
      ),
    )
    .limit(25);
  return [
    ...workItems,
    ...sent
      .filter((o) => o.expiresAt > clock.now())
      .map((o) => ({
        id: o.id,
        kind: "offer",
        title: "",
        href: `/messages/offers/${o.id}`,
      })),
    ...requests
      .filter((r) => r.contract_requests.requestedBy !== uid)
      .map((r) => ({
        id: r.contract_requests.id,
        kind: "request",
        title: r.contracts.title,
        href: `/workroom/${r.contracts.id}`,
      })),
  ].slice(0, 25);
}
export async function getOffer(
  uid: string,
  offerId: string,
  db: Database | Transaction = getDatabase(),
) {
  const [offer] = await db
    .select()
    .from(offers)
    .where(
      and(
        eq(offers.id, z.uuid().parse(offerId)),
        or(eq(offers.clientId, uid), eq(offers.freelancerId, uid)),
      ),
    );
  if (!offer) throw new DomainError("FORBIDDEN");
  return offer;
}

export async function getContractFiles(
  uid: string,
  contractId: string,
  cursor?: string,
  db: Database | Transaction = getDatabase(),
) {
  const { contract } = await getContractHeader(uid, contractId, db);
  const before = cursor ? z.uuid().parse(cursor) : null;
  const rows = unionAll(
    db
      .select({
        id: deliveries.id,
        files: deliveries.files,
        createdAt: deliveries.createdAt,
      })
      .from(deliveries)
      .where(eq(deliveries.contractId, contractId)),
    db
      .select({
        id: messages.id,
        files: messages.attachments,
        createdAt: messages.createdAt,
      })
      .from(messages)
      .innerJoin(conversations, eq(conversations.id, messages.conversationId))
      .where(eq(conversations.contractId, contractId)),
  ).as("file_rows");
  const result = await db
    .select()
    .from(rows)
    .where(
      and(
        sql`jsonb_array_length(coalesce(${rows.files},'[]'::jsonb))>0`,
        before
          ? sql`(${rows.createdAt},${rows.id}) < (select created_at,id from (select created_at,id from deliveries where contract_id=${contractId} union all select m.created_at,m.id from messages m join conversations c on c.id=m.conversation_id where c.contract_id=${contractId}) cursor_rows where id=${before})`
          : undefined,
      ),
    )
    .orderBy(desc(rows.createdAt), desc(rows.id))
    .limit(26);
  const page = result.slice(0, 25),
    last = page.at(-1),
    requirements = z
      .object({
        answers: z
          .array(z.object({ file: attachmentSchema.optional() }))
          .default([]),
      })
      .safeParse(contract.requirements);
  return {
    files: [
      ...page.flatMap((row) =>
        z.array(attachmentSchema).catch([]).parse(row.files),
      ),
      ...(!cursor && requirements.success
        ? requirements.data.answers.flatMap((a) => (a.file ? [a.file] : []))
        : []),
    ],
    nextCursor: result.length > 25 && last ? last.id : null,
  };
}
