import type { ContractState, MilestoneState } from "@gigwura/shared/enums";
export function availableActions(
  c: { state: ContractState; revisionsPerDelivery: number },
  m: { state: MilestoneState; revisionsUsed: number },
  role: "client" | "freelancer",
) {
  const actions: (
    "requirements" | "fund" | "deliver" | "approve" | "revise" | "refund"
  )[] = [];
  if (
    role === "client" &&
    c.state === "awaiting_requirements" &&
    m.state === "funded"
  )
    actions.push("requirements");
  if (
    role === "client" &&
    ["awaiting_funding", "funding_pending"].includes(m.state) &&
    ["active", "awaiting_requirements"].includes(c.state)
  )
    actions.push("fund");
  if (!["active", "paused"].includes(c.state)) return actions;
  if (
    role === "freelancer" &&
    ["funded", "revision_requested"].includes(m.state)
  )
    actions.push("deliver");
  if (role === "client" && m.state === "submitted") {
    actions.push("approve", "refund");
    if (m.revisionsUsed < c.revisionsPerDelivery) actions.push("revise");
  }
  return actions;
}
