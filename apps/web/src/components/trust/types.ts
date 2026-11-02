import type * as Reviews from "@/server/reviews/actions";
import type * as Requests from "@/server/requests/actions";
import type * as Disputes from "@/server/disputes/actions";
import type * as Trust from "@/server/trust/actions";
export type TrustActions = typeof Reviews &
  typeof Requests &
  typeof Disputes &
  typeof Trust;
