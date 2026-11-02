import { machine } from "./machine";
import type { ProposalStatus } from "../enums";
export const { transitions, canTransition, assertTransition } =
  machine<ProposalStatus>("proposal", {
    submitted: ["shortlisted", "declined", "withdrawn", "hired", "closed"],
    shortlisted: ["declined", "withdrawn", "hired", "closed"],
    declined: [],
    withdrawn: [],
    hired: [],
    closed: [],
  });
