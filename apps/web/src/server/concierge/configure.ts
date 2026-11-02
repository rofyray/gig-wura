import "server-only";
import { configureConciergeInvites } from "@gigwura/server/concierge/index";
import { inviteToJob } from "@gigwura/server/jobs/index";

export function configureConcierge() {
  configureConciergeInvites(inviteToJob);
}
