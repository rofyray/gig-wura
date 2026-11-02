import "server-only";
import { eq } from "drizzle-orm";
import {
  contracts,
  milestones,
  getDatabase,
  type Database,
  type Transaction,
} from "@gigwura/db";
import { DomainError } from "@gigwura/shared/errors";
import { clock } from "../clock";
import { enqueueTask, cancelTasks } from "../scheduler";
import { notify } from "../notify";
import {
  lockContract,
  activeParticipant,
  addActivity,
  contractMessage,
} from "./common";
import { advanceContract } from "./work";
import {
  monthlySchema,
  dateOnly,
  dateFrom,
  cycleDates,
  shiftDays,
} from "./terms";
export async function openCycle(tx: Transaction, contractId: string) {
  const { c, ms } = await lockContract(tx, contractId);
  if (c.type !== "monthly" || c.state !== "active") return;
  const monthly = monthlySchema.parse(c.monthly);
  if (
    monthly.ends_after_cycle &&
    monthly.cycle_count >= monthly.ends_after_cycle
  )
    return;
  if (shiftDays(dateFrom(monthly.next_cycle_start_date), -3) > clock.now())
    return;
  const previous = ms.at(-1);
  if (!previous?.cycleEnd) throw new DomainError("VALIDATION");
  // A stale worker must not create multiple advance cycles or overtake unpaid work.
  if (
    previous.seq !== monthly.cycle_count ||
    ["awaiting_funding", "funding_pending"].includes(previous.state)
  )
    return;
  const dates = cycleDates(monthly.next_cycle_start_date),
    seq = monthly.cycle_count + 1;
  const [m] = await tx
    .insert(milestones)
    .values({
      contractId,
      seq,
      kind: "cycle",
      title: c.title,
      amountPesewas: monthly.amount_pesewas,
      state: "awaiting_funding",
      cycleStart: dates.start,
      cycleEnd: dates.end,
      checklist: monthly.deliverables.map((text) => ({ text, done: false })),
    })
    .returning();
  await tx
    .update(contracts)
    .set({
      currentMilestoneId: m!.id,
      valuePesewas: c.valuePesewas + monthly.amount_pesewas,
      monthly: {
        ...monthly,
        cycle_count: seq,
        next_cycle_start_date: dates.next,
      },
      updatedAt: clock.now(),
    })
    .where(eq(contracts.id, contractId));
  await enqueueTask(
    tx,
    "open_cycle",
    contractId,
    shiftDays(dateFrom(dates.next), -3),
    seq + 1,
  );
  for (const day of [-1, 0, 7])
    await enqueueTask(
      tx,
      "remind_funding",
      m!.id,
      shiftDays(dateFrom(dates.start), day),
      day + 1,
    );
  await addActivity(
    tx,
    c.id,
    "cycle_opened",
    { role: "system" },
    { milestoneId: m!.id, title: c.title, cycle: seq },
  );
  await contractMessage(tx, c.id, "cycle_opened", {
    milestoneId: m!.id,
    title: c.title,
  });
  await notify(tx, c.clientId, "milestone_awaiting_funding", {
    contractId,
    milestoneId: m!.id,
    title: c.title,
    amount: monthly.amount_pesewas,
  });
}
async function setPaused(
  actorId: string,
  contractId: string,
  paused: boolean,
  db: Database | Transaction,
) {
  return db.transaction(async (tx) => {
    const { c } = await lockContract(tx, contractId),
      role = await activeParticipant(tx, actorId, c);
    if (c.type !== "monthly") throw new DomainError("ILLEGAL_TRANSITION");
    if (c.state === (paused ? "paused" : "active")) return;
    if (c.state !== (paused ? "active" : "paused"))
      throw new DomainError("ILLEGAL_TRANSITION");
    const monthly = monthlySchema.parse(c.monthly);
    await tx
      .update(contracts)
      .set({
        state: paused ? "paused" : "active",
        monthly: {
          ...monthly,
          paused_at: paused ? clock.now().toISOString() : null,
        },
        updatedAt: clock.now(),
      })
      .where(eq(contracts.id, c.id));
    const type = paused
      ? ("retainer_paused" as const)
      : ("retainer_resumed" as const);
    await addActivity(tx, c.id, type, { id: actorId, role });
    await contractMessage(tx, c.id, type);
    for (const uid of [c.clientId, c.freelancerId])
      await notify(tx, uid, type, { contractId: c.id, title: c.title });
    // A consumed paused job cannot be re-enqueued with the same dedupe key.
    // Resume immediately evaluates the next due cycle; future jobs stay pending.
    if (!paused) await openCycle(tx, c.id);
  });
}
export const pauseRetainer = (
  actorId: string,
  contractId: string,
  db: Database | Transaction = getDatabase(),
) => setPaused(actorId, contractId, true, db);
export const resumeRetainer = (
  actorId: string,
  contractId: string,
  db: Database | Transaction = getDatabase(),
) => setPaused(actorId, contractId, false, db);
export async function cancelRetainer(
  actorId: string,
  contractId: string,
  db: Database | Transaction = getDatabase(),
) {
  return db.transaction(async (tx) => {
    const { c, ms } = await lockContract(tx, contractId),
      role = await activeParticipant(tx, actorId, c);
    if (c.type !== "monthly" || !["active", "paused"].includes(c.state))
      throw new DomainError("ILLEGAL_TRANSITION");
    const monthly = monthlySchema.parse(c.monthly);
    if (monthly.ends_after_cycle)
      return { endsAfterCycle: monthly.ends_after_cycle };
    const today = dateOnly(clock.now());
    const current =
      ms.find(
        (m) =>
          m.cycleStart &&
          m.cycleEnd &&
          m.cycleStart <= today &&
          m.cycleEnd >= today,
      ) ?? ms.at(-1)!;
    const remaining = Math.ceil(
      (shiftDays(dateFrom(current.cycleEnd!), 1).getTime() -
        clock.now().getTime()) /
        86400000,
    );
    const endsAfterCycle = Math.max(
      monthly.cycle_count,
      current.seq + (remaining < monthly.notice_days ? 1 : 0),
    );
    await tx
      .update(contracts)
      .set({
        monthly: { ...monthly, ends_after_cycle: endsAfterCycle },
        updatedAt: clock.now(),
      })
      .where(eq(contracts.id, c.id));
    await addActivity(
      tx,
      c.id,
      "retainer_cancelled",
      { id: actorId, role },
      { endsAfterCycle },
    );
    await contractMessage(tx, c.id, "retainer_cancelled", {
      title: String(endsAfterCycle),
    });
    for (const uid of [c.clientId, c.freelancerId])
      await notify(tx, uid, "retainer_cancelled", {
        contractId: c.id,
        title: c.title,
        cycle: endsAfterCycle,
      });
    if (endsAfterCycle <= monthly.cycle_count)
      await cancelTasks(tx, "open_cycle", c.id, { skipLocked: true });
    await advanceContract(tx, c.id);
    return { endsAfterCycle };
  });
}
export async function remindFunding(tx: Transaction, milestoneId: string) {
  const [ref] = await tx
    .select({ contractId: milestones.contractId })
    .from(milestones)
    .where(eq(milestones.id, milestoneId));
  if (!ref) return;
  const { c, ms } = await lockContract(tx, ref.contractId),
    m = ms.find((row) => row.id === milestoneId);
  if (
    !m ||
    c.type !== "monthly" ||
    !["active", "paused"].includes(c.state) ||
    !["awaiting_funding", "funding_pending"].includes(m.state)
  )
    return;
  if (
    m.cycleStart &&
    shiftDays(dateFrom(m.cycleStart), 7) <= clock.now() &&
    c.state === "active"
  ) {
    const monthly = monthlySchema.parse(c.monthly);
    await tx
      .update(contracts)
      .set({
        state: "paused",
        monthly: { ...monthly, paused_at: clock.now().toISOString() },
        updatedAt: clock.now(),
      })
      .where(eq(contracts.id, c.id));
    await addActivity(
      tx,
      c.id,
      "retainer_paused",
      { role: "system" },
      { reason: "unfunded_cycle" },
    );
    await contractMessage(tx, c.id, "retainer_paused");
    for (const uid of [c.clientId, c.freelancerId])
      await notify(tx, uid, "retainer_paused", {
        contractId: c.id,
        title: c.title,
      });
  } else
    await notify(tx, c.clientId, "milestone_awaiting_funding", {
      contractId: c.id,
      milestoneId,
      title: m.title,
      amount: m.amountPesewas,
    });
}
