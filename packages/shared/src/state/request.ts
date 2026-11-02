import { machine } from "./machine";
import type { RequestStatus } from "../enums";
export const { transitions, canTransition, assertTransition } =
  machine<RequestStatus>("request", {
    open: ["accepted", "declined", "withdrawn", "escalated"],
    accepted: ["resolved"],
    declined: ["escalated"],
    escalated: ["resolved"],
    withdrawn: [],
    resolved: [],
  });
