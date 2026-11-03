import { NextRequest, NextResponse } from "next/server";
import { loadOnboarding } from "@/components/onboarding/load";
import { getVerifiedAuthContext } from "@/server/auth/session";
import {
  AUTH_CONTINUATION_COOKIE,
  safeAuthContinuation,
} from "@/components/auth/continuation";
/** Re-check persisted completion after authentication, including OAuth, before using a return destination. */
export async function GET(request: NextRequest) {
  const { user, freelancer } = await loadOnboarding();
  const auth = await getVerifiedAuthContext();
  if (auth?.appMetadata.role === "admin") {
    const response = new NextResponse(null, {
      status: 307,
      headers: {
        Location: "/admin",
        "Cache-Control": "private, no-store",
        "Referrer-Policy": "no-referrer",
      },
    });
    response.cookies.delete(AUTH_CONTINUATION_COOKIE);
    return response;
  }
  const progress =
    typeof user.onboarding === "object" &&
    user.onboarding !== null &&
    !Array.isArray(user.onboarding)
      ? (user.onboarding as Record<string, unknown>)
      : {};
  let mandatory: string | null = null;
  if (!user.isClient && !user.isFreelancer) mandatory = "/onboarding/start";
  else if (user.activeMode === "client" && progress.client !== "done")
    mandatory = "/onboarding/client";
  else if (user.activeMode === "freelancer" && progress.freelancer !== "done")
    mandatory =
      !freelancer ||
      freelancer.applicationStatus === "draft" ||
      freelancer.applicationStatus === "changes_requested"
        ? "/onboarding/freelancer"
        : "/onboarding/status";
  const next = safeAuthContinuation(
    request.cookies.get(AUTH_CONTINUATION_COOKIE)?.value,
  );
  const response = new NextResponse(null, {
    status: 307,
    headers: { Location: mandatory ?? next ?? "/dashboard" },
  });
  response.headers.set("Cache-Control", "private, no-store");
  response.headers.set("Referrer-Policy", "no-referrer");
  if (!mandatory) response.cookies.delete(AUTH_CONTINUATION_COOKIE);
  return response;
}
