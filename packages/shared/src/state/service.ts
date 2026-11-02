import { machine } from "./machine";
import type { ServiceStatus } from "../enums";
export const { transitions, canTransition, assertTransition } =
  machine<ServiceStatus>("service", {
    draft: ["pending_review"],
    pending_review: ["published", "changes_requested"],
    published: ["paused", "archived", "pending_review"],
    changes_requested: ["pending_review"],
    paused: ["published", "archived"],
    archived: [],
  });
