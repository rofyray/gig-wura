import { machine } from "./machine";
import type { ContractState } from "../enums";
export const { transitions, canTransition, assertTransition } =
  machine<ContractState>("contract", {
    awaiting_requirements: ["active", "cancelled"],
    active: ["paused", "in_dispute", "completed", "ended", "cancelled"],
    paused: ["active", "in_dispute", "ended", "cancelled"],
    in_dispute: ["active", "completed", "ended"],
    completed: [],
    cancelled: [],
    ended: [],
  });
