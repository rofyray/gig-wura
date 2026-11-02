import { machine } from "./machine";
import type { OfferStatus } from "../enums";
export const { transitions, canTransition, assertTransition } =
  machine<OfferStatus>("offer", {
    sent: ["accepted", "declined", "withdrawn", "expired"],
    accepted: [],
    declined: [],
    withdrawn: [],
    expired: [],
  });
