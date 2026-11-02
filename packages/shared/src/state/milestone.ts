import { machine } from "./machine";
import type { MilestoneState } from "../enums";
export const { transitions, canTransition, assertTransition } =
  machine<MilestoneState>("milestone", {
    scheduled: ["awaiting_funding", "cancelled"],
    awaiting_funding: ["funding_pending", "cancelled"],
    funding_pending: ["funded", "awaiting_funding"],
    funded: ["submitted", "in_dispute", "refunded", "partially_refunded"],
    submitted: [
      "revision_requested",
      "approved",
      "in_dispute",
      "refunded",
      "partially_refunded",
    ],
    revision_requested: ["submitted", "in_dispute"],
    approved: ["released"],
    released: [],
    in_dispute: ["released", "refunded", "partially_refunded"],
    refunded: [],
    partially_refunded: [],
    cancelled: [],
  });
