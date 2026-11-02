import { machine } from "./machine";
import type { DisputeState } from "../enums";
export const { transitions, canTransition, assertTransition } =
  machine<DisputeState>("dispute", {
    open: ["awaiting_response"],
    awaiting_response: ["under_review"],
    under_review: ["decided"],
    decided: ["closed"],
    closed: [],
  });
