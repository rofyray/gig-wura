import { machine } from "./machine";
import type { ApplicationStatus } from "../enums";
export const { transitions, canTransition, assertTransition } =
  machine<ApplicationStatus>("application", {
    draft: ["submitted"],
    submitted: ["approved", "changes_requested", "rejected"],
    approved: [],
    changes_requested: ["submitted"],
    rejected: [],
  });
