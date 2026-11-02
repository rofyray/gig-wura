import { machine } from "./machine";
import type { ReviewStatus } from "../enums";
export const { transitions, canTransition, assertTransition } =
  machine<ReviewStatus>("review", {
    sealed: ["published"],
    published: ["hidden"],
    hidden: [],
  });
