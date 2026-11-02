import { machine } from "./machine";
import type { JobStatus } from "../enums";
export const { transitions, canTransition, assertTransition } =
  machine<JobStatus>("job", {
    draft: ["pending_review"],
    pending_review: ["open", "rejected"],
    open: ["closed", "filled", "cancelled"],
    closed: [],
    filled: [],
    cancelled: [],
    rejected: [],
  });
