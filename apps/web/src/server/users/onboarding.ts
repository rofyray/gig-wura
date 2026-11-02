"use server";
import { z } from "zod";
import { cookies } from "next/headers";
import {
  AUTH_CONTINUATION_COOKIE,
  safeServiceContinuation,
} from "@/components/auth/continuation";
import { containsContactInfo } from "@gigwura/server/users/validation";
import { action, serviceAction } from "@/lib/action";
import {
  identitySchema,
  saveIdentity as save,
  checkHandleAvailability as check,
  profileReadiness,
} from "@gigwura/server/users/onboarding";
import { kyc } from "@/server/kyc/context";
import { getDatabase } from "@gigwura/db";
import { revalidateTag } from "next/cache";
const saveAction = action(identitySchema, async (input, { tx, user }) => {
  const result = await save(tx, user.id, input);
  revalidateTag(`profile:${user.id}`, "max");
  return result;
});
export async function saveIdentity(input: unknown) {
  return saveAction(input);
}
const handleAction = action(z.string().max(30), (input, { tx, user }) =>
  check(tx, user.id, input),
);
export async function checkHandleAvailability(input: unknown) {
  return handleAction(input);
}
const readinessAction = serviceAction(
  z.strictObject({}),
  async (_, { user }) => {
    const profile = await getDatabase().transaction((tx) =>
      profileReadiness(tx, user.id),
    );
    const verified = await kyc.kycGuard(user.id);
    return {
      ...profile,
      complete: profile.complete && !profile.contact && verified,
      missing: [
        ...profile.missing,
        ...(profile.contact ? ["contact"] : []),
        ...(verified ? [] : ["kyc"]),
      ],
    };
  },
);
export async function getApplicationReadiness() {
  return readinessAction({});
}
const textCheck = serviceAction(
  z.strictObject({ headline: z.string().max(70), bio: z.string().max(1200) }),
  (input) =>
    Promise.resolve({
      hasContactInfo: containsContactInfo(`${input.headline} ${input.bio}`),
    }),
);
export async function checkProfileText(input: unknown) {
  return textCheck(input);
}

/** Pre-auth bounded return intent. No account or application state is changed. */
export async function rememberAuthContinuation(input: unknown) {
  const next = safeServiceContinuation(input);
  if (!next) return { ok: false as const, errorKey: "errors.validation" };
  (await cookies()).set(AUTH_CONTINUATION_COOKIE, next, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 1800,
  });
  return { ok: true as const, data: {} };
}
