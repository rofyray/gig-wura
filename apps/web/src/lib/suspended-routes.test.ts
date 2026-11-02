import { expect, it } from "vitest";
import { suspendedPageAllowed } from "./suspended-routes";
it("limits suspended page access to appeal, wallet, guidelines and session callback", () => {
  for (const path of [
    "/account/suspended",
    "/wallet",
    "/guidelines",
    "/auth/callback",
  ])
    expect(suspendedPageAllowed(path)).toBe(true);
  for (const path of [
    "/",
    "/admin",
    "/profile/edit",
    "/wallet/other",
    "/guidelines/../jobs",
    "/jobs",
    "/workroom/contract",
  ])
    expect(suspendedPageAllowed(path)).toBe(false);
});
