import "server-only";
import { and, eq, isNull, or, inArray } from "drizzle-orm";
import { contractRequests, disputes } from "@gigwura/db";
import { registerTaskHandler, type TaskHandler } from "../scheduler";
import { serviceRequirementsDeadline } from "../services/requirements";
import { expireOffer } from "./offers";
import { approveDeliveryTx } from "./work";
import { openCycle, remindFunding } from "./retainers";
import { lockWork } from "./common";
import { notify } from "../notify";
import { serviceConfig } from "../services";
import { shiftDays } from "./terms";
import { effectiveWorkState } from "./work-state";
import { clock } from "../clock";
export const contractTaskHandlers = {
  expire_offer: async (task, tx) => {
    await expireOffer(tx, task.refId);
  },
  requirements_deadline: serviceRequirementsDeadline,
  auto_approve: async (task, tx) => {
    await approveDeliveryTx(tx, task.refId, "auto", undefined, task);
  },
  remind_approval: async (task, tx) => {
    const { c, m } = await lockWork(tx, task.refId),
      config = await serviceConfig(tx);
    if (
      (await effectiveWorkState(tx, m)) !== "submitted" ||
      !m.autoApproveAt ||
      m.autoApproveAt <= clock.now() ||
      ![3, 4].some(
        (day) =>
          task.dedupeKey ===
          `remind_approval:${m.id}:${m.autoApproveAt!.getTime() * 10 + day}`,
      ) ||
      clock.now() <
        shiftDays(m.autoApproveAt, 3 - config.timers.auto_approve_days)
    )
      return;
    const [request] = await tx
      .select({ id: contractRequests.id })
      .from(contractRequests)
      .where(
        and(
          eq(contractRequests.contractId, c.id),
          eq(contractRequests.status, "open"),
          or(
            isNull(contractRequests.milestoneId),
            eq(contractRequests.milestoneId, m.id),
          ),
        ),
      )
      .limit(1);
    const [dispute] = await tx
      .select({ id: disputes.id })
      .from(disputes)
      .where(
        and(
          eq(disputes.milestoneId, m.id),
          inArray(disputes.state, [
            "open",
            "awaiting_response",
            "under_review",
          ]),
        ),
      )
      .limit(1);
    if (request || dispute) return;
    await notify(tx, c.clientId, "auto_approve_reminder", {
      contractId: c.id,
      milestoneId: m.id,
      title: m.title,
      date: m.autoApproveAt.toISOString(),
      count: Math.max(
        1,
        Math.ceil(
          (m.autoApproveAt.getTime() - clock.now().getTime()) / 86400000,
        ),
      ),
    });
  },
  open_cycle: async (task, tx) => {
    await openCycle(tx, task.refId);
  },
  remind_funding: async (task, tx) => {
    await remindFunding(tx, task.refId);
  },
} satisfies Record<string, TaskHandler>;
export function registerContractTasks() {
  for (const [type, handler] of Object.entries(contractTaskHandlers))
    registerTaskHandler(type as keyof typeof contractTaskHandlers, handler);
}
