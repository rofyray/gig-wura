import { machine } from "./machine";
import type { PayoutStatus } from "../enums";
export const { transitions, canTransition, assertTransition } =
  machine<PayoutStatus>("payout", {
    queued: ["processing", "on_hold"],
    processing: ["success", "failed", "reversed"],
    success: [],
    failed: ["queued"],
    reversed: ["queued"],
    on_hold: ["queued"],
  });
