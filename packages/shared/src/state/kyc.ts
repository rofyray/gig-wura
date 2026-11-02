import { machine } from "./machine";
import type { KycStatus } from "../enums";
export const { transitions, canTransition, assertTransition } =
  machine<KycStatus>("kyc", {
    none: ["initiated"],
    initiated: ["pending", "expired"],
    pending: ["verified", "failed", "manual_review"],
    verified: [],
    failed: ["initiated"],
    manual_review: ["verified", "failed"],
    expired: ["initiated"],
  });
