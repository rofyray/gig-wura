import "server-only";
import { and, eq, inArray, sql } from "drizzle-orm";
import {
  contracts,
  milestones,
  users,
  services,
  freelancerProfiles,
  clientProfiles,
  contractActivity,
  getDatabase,
  type Transaction,
} from "@gigwura/db";
import { z } from "zod";
import { fundingBreakdown } from "@gigwura/shared/fees";
import { DomainError } from "@gigwura/shared/errors";
import { clock } from "../clock";
import { isBlockedBetween } from "../messaging/blocks";
import { createContractConversation, postSystemMessage } from "../messaging";
import { notify } from "../notify";
import { enqueueTask } from "../scheduler";
import {
  serviceConfig,
  requireServiceCategory,
  type ServiceConnection,
} from "./index";
import { storedTierSchema, tierKeySchema } from "./validation";
import { requirementSchema } from "@gigwura/shared/schemas/marketplace";
export const orderRequirementsSchema = z.object({
  questions: z.array(requirementSchema),
  answers: z.array(z.unknown()).default([]),
  delivery_days: z.number().int().positive(),
  due_at: z.string().optional(),
  submitted_at: z.string().optional(),
  activated_at: z.string().optional(),
});
export function addDays(date: Date, days: number) {
  return new Date(date.getTime() + days * 86400000);
}
export function nextMonth(date: Date) {
  const day = date.getUTCDate();
  const out = new Date(date);
  out.setUTCDate(1);
  out.setUTCMonth(out.getUTCMonth() + 1);
  const end = new Date(
    Date.UTC(out.getUTCFullYear(), out.getUTCMonth() + 1, 0),
  ).getUTCDate();
  out.setUTCDate(Math.min(day, end));
  return out;
}
/** Temporary P4 owner; L-CON adopts this unchanged public contract in W3. */
export async function createServiceOrder(
  clientId: string,
  serviceId: string,
  tierKey: "basic" | "standard" | "premium",
  db: ServiceConnection = getDatabase(),
) {
  serviceId = z.uuid().parse(serviceId).toLowerCase();
  tierKey = tierKeySchema.parse(tierKey);
  return db.transaction((tx) =>
    createContractFromServiceOrder(tx, clientId, serviceId, tierKey),
  );
}
/** Checkout receipt uses the persisted order snapshot, including on a retry. */
export async function prepareServiceCheckout(
  clientId: string,
  serviceId: string,
  tierKey: "basic" | "standard" | "premium",
  db: ServiceConnection = getDatabase(),
) {
  return db.transaction(async (tx) => {
    const order = await createServiceOrder(clientId, serviceId, tierKey, tx);
    const [contract] = await tx
      .select()
      .from(contracts)
      .where(eq(contracts.id, order.contractId));
    if (!contract) throw new DomainError("FORBIDDEN");
    return {
      ...order,
      fundedDestination: orderRequirementsSchema.parse(contract.requirements)
        .questions.length
        ? `/orders/${contract.id}/requirements`
        : `/workroom/${contract.id}`,
      processingFeeBps: contract.processingFeeBps,
      total: fundingBreakdown(contract.valuePesewas, contract.processingFeeBps),
    };
  });
}
export async function createContractFromServiceOrder(
  tx: Transaction,
  clientId: string,
  serviceId: string,
  tierKey: "basic" | "standard" | "premium",
) {
  await tx.execute(
    sql`select pg_advisory_xact_lock(hashtextextended(${`service-order:${clientId}:${serviceId}:${tierKey}`},0))`,
  );
  const [found] = await tx
    .select({ freelancerId: services.freelancerId })
    .from(services)
    .where(eq(services.id, serviceId));
  if (!found || found.freelancerId === clientId)
    throw new DomainError("FORBIDDEN");
  // Match profile mutation ordering: account, profile, then listing. Both participants
  // are locked in canonical order so simultaneous cross-purchases cannot deadlock.
  for (const uid of [clientId, found.freelancerId].sort())
    await tx
      .select({ id: users.id })
      .from(users)
      .where(eq(users.id, uid))
      .for("update");
  await tx
    .select({ id: freelancerProfiles.userId })
    .from(freelancerProfiles)
    .where(eq(freelancerProfiles.userId, found.freelancerId))
    .for("share");
  const [service] = await tx
    .select()
    .from(services)
    .where(eq(services.id, serviceId))
    .for("share");
  if (!service || service.status !== "published")
    throw new DomainError("FORBIDDEN");
  const [client] = await tx
    .select({ user: users, profile: clientProfiles })
    .from(users)
    .innerJoin(clientProfiles, eq(clientProfiles.userId, users.id))
    .where(eq(users.id, clientId));
  const [freelancer] = await tx
    .select({ user: users, profile: freelancerProfiles })
    .from(users)
    .innerJoin(freelancerProfiles, eq(freelancerProfiles.userId, users.id))
    .where(eq(users.id, service.freelancerId));
  if (
    client?.user.status !== "active" ||
    !client.user.isClient ||
    !client.profile.entityType ||
    freelancer?.user.status !== "active" ||
    !freelancer.profile.published
  )
    throw new DomainError("FORBIDDEN");
  if (await isBlockedBetween(clientId, service.freelancerId, tx))
    throw new DomainError("BLOCKED");
  await requireServiceCategory(
    tx,
    service.categoryId,
    service.subcategoryId,
    freelancer.profile.badges,
  );
  const [existing] = await tx
    .select({ contractId: contracts.id, milestoneId: milestones.id })
    .from(contracts)
    .innerJoin(milestones, eq(milestones.id, contracts.currentMilestoneId))
    .where(
      and(
        eq(contracts.clientId, clientId),
        eq(contracts.serviceId, serviceId),
        eq(contracts.tierKey, tierKey),
        eq(contracts.fundedPesewas, 0),
        inArray(contracts.state, ["active", "awaiting_requirements"]),
        inArray(milestones.state, ["awaiting_funding", "funding_pending"]),
      ),
    )
    .limit(1);
  if (existing) return existing;
  const tier = z
    .array(storedTierSchema)
    .parse(service.tiers)
    .find((t) => t.key === tierKey);
  if (!tier) throw new DomainError("VALIDATION");
  const config = await serviceConfig(tx);
  if (
    tier.price_pesewas < config.limits.min_milestone_pesewas ||
    tier.price_pesewas > config.limits.max_milestone_pesewas
  )
    throw new DomainError("AMOUNT_OUT_OF_RANGE");
  const questions = z.array(requirementSchema).parse(service.requirements),
    now = clock.now(),
    next = nextMonth(now),
    monthly = service.billing === "monthly";
  const [contract] = await tx
    .insert(contracts)
    .values({
      clientId,
      freelancerId: service.freelancerId,
      source: "service",
      serviceId,
      tierKey,
      title: service.title,
      description: service.description,
      type: monthly ? "monthly" : "milestones",
      state: questions.length ? "awaiting_requirements" : "active",
      requirements: {
        questions,
        answers: [],
        delivery_days: tier.delivery_days,
      },
      revisionsPerDelivery: tier.revisions,
      platformFeeBps: config.platformFeeBps,
      processingFeeBps: config.processingFeeBps,
      configVersion: config.version,
      clientEntityType: client.profile.entityType,
      valuePesewas: tier.price_pesewas,
      monthly: monthly
        ? {
            amount_pesewas: tier.price_pesewas,
            deliverables: tier.features,
            notice_days: config.timers.retainer_notice_days,
            cycle_count: 1,
            next_cycle_start_date: next.toISOString().slice(0, 10),
            paused_at: null,
            ends_after_cycle: null,
          }
        : null,
    })
    .returning();
  const [milestone] = await tx
    .insert(milestones)
    .values({
      contractId: contract!.id,
      seq: 1,
      kind: monthly ? "cycle" : "milestone",
      title: tier.name,
      description: tier.summary,
      amountPesewas: tier.price_pesewas,
      state: "awaiting_funding",
      ...(monthly
        ? {
            cycleStart: now.toISOString().slice(0, 10),
            cycleEnd: addDays(next, -1).toISOString().slice(0, 10),
          }
        : {}),
      checklist: tier.features.map((text) => ({ text, done: false })),
    })
    .returning();
  await tx
    .update(contracts)
    .set({ currentMilestoneId: milestone!.id })
    .where(eq(contracts.id, contract!.id));
  const conversation = await createContractConversation(tx, contract!.id);
  await postSystemMessage(tx, conversation.id, "contract_created", {
    contractId: contract!.id,
    title: service.title,
  });
  await tx.insert(contractActivity).values({
    contractId: contract!.id,
    type: "contract_created",
    actorId: clientId,
    actorRole: "client",
    payload: { serviceId, tierKey },
  });
  return { contractId: contract!.id, milestoneId: milestone!.id };
}
/** Called inside the successful-funding transaction; harmless on replay/non-service contracts. */
export async function activateFundedServiceOrder(
  tx: Transaction,
  contractId: string,
): Promise<void> {
  const [contract] = await tx
    .select()
    .from(contracts)
    .where(eq(contracts.id, contractId))
    .for("update");
  if (
    !contract ||
    contract.source !== "service" ||
    !contract.currentMilestoneId ||
    !["active", "awaiting_requirements"].includes(contract.state)
  )
    return;
  const [milestone] = await tx
    .select()
    .from(milestones)
    .where(eq(milestones.id, contract.currentMilestoneId))
    .for("update");
  if (!milestone || milestone.seq !== 1 || milestone.state !== "funded") return;
  const requirements = orderRequirementsSchema.parse(contract.requirements);
  if (requirements.activated_at) return;
  const now = clock.now(),
    fundedAt = milestone.fundedAt ?? now,
    config = await serviceConfig(tx);
  if (requirements.questions.length) {
    const due = addDays(fundedAt, config.timers.requirements_deadline_days);
    await tx
      .update(contracts)
      .set({
        requirements: {
          ...requirements,
          activated_at: now.toISOString(),
          due_at: due.toISOString(),
        },
      })
      .where(eq(contracts.id, contractId));
    for (const day of [2, 5])
      if (addDays(fundedAt, day) < due)
        await enqueueTask(
          tx,
          "requirements_deadline",
          contractId,
          addDays(fundedAt, day),
          day,
        );
    await enqueueTask(tx, "requirements_deadline", contractId, due, 0);
    await notify(tx, contract.clientId, "requirements_needed", {
      contractId,
      title: contract.title,
      date: due.toISOString().slice(0, 10),
    });
  } else {
    await tx
      .update(contracts)
      .set({
        startedAt: fundedAt,
        requirements: { ...requirements, activated_at: now.toISOString() },
      })
      .where(eq(contracts.id, contractId));
    await tx
      .update(milestones)
      .set({
        dueDate: addDays(fundedAt, requirements.delivery_days)
          .toISOString()
          .slice(0, 10),
      })
      .where(eq(milestones.id, milestone.id));
  }
}
