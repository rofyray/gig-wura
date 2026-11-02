import { machine } from "./machine";
import type { PaymentStatus } from "../enums";
export const { transitions, canTransition, assertTransition } =
  machine<PaymentStatus>("payment", {
    initialized: ["pending"],
    pending: ["success", "failed", "abandoned"],
    success: ["reversed"],
    failed: [],
    abandoned: [],
    reversed: [],
  });
