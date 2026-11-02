"use server";
import { z } from "zod";
import { revalidateTag } from "next/cache";
import { clientProfileDraftSchema } from "@gigwura/shared/schemas/profiles";
import {
  availabilitySchema,
  handleSchema,
  modesSchema,
  portfolioSchema,
  profilePatchSchema,
} from "@gigwura/server/users/validation";
import { action } from "../../lib/action";
import {
  notificationPreferencesSchema,
  updateNotificationPrefs,
} from "@gigwura/server/users/settings";
import { dataRights } from "./dataRights";
import { createClient } from "../../lib/supabase/server";
import { withVerifiedAuth, getSessionUser } from "../auth/session";
import { userServices } from "./service";
const empty = z.strictObject({});
const choose = action(modesSchema, async (input, { tx, user }) =>
  userServices(tx).chooseModes(user.id, input),
);
export async function chooseModes(input: unknown) {
  return withVerifiedAuth(() => choose(input));
}
const switchUser = action(
  z.enum(["client", "freelancer"]),
  async (mode, { tx, user }) => userServices(tx).switchMode(user.id, mode),
);
export async function switchMode(input: unknown) {
  return withVerifiedAuth(() => switchUser(input));
}
const add = action(
  z.enum(["client", "freelancer"]),
  async (mode, { tx, user }) => userServices(tx).addMode(user.id, mode),
);
export async function addMode(input: unknown) {
  return withVerifiedAuth(() => add(input));
}
const saveClient = action(
  clientProfileDraftSchema,
  async (input, { tx, user }) =>
    userServices(tx).saveClientProfile(user.id, input),
);
export async function saveClientProfile(input: unknown) {
  return withVerifiedAuth(() => saveClient(input));
}
const finishClient = action(empty, async (_input, { tx, user }) =>
  userServices(tx).completeClientOnboarding(user.id),
);
export async function completeClientOnboarding() {
  return withVerifiedAuth(() => finishClient({}));
}
const saveFreelancer = action(
  profilePatchSchema,
  async (input, { tx, user }) => {
    const result = await userServices(tx).saveFreelancerProfile(user.id, input);
    revalidateTag(`profile:${user.id}`, "max");
    return result;
  },
);
export async function saveFreelancerProfile(input: unknown) {
  return withVerifiedAuth(() => saveFreelancer(input));
}
const reserve = action(handleSchema, async (input, { tx, user }) =>
  userServices(tx).reserveHandle(user.id, input),
);
export async function reserveHandle(input: unknown) {
  return withVerifiedAuth(() => reserve(input));
}
const portfolio = action(portfolioSchema, async (input, { tx, user }) => {
  const result = await userServices(tx).savePortfolioItem(user.id, input);
  revalidateTag(`profile:${user.id}`, "max");
  return result;
});
export async function savePortfolioItem(input: unknown) {
  return withVerifiedAuth(() => portfolio(input));
}
const remove = action(z.uuid(), async (input, { tx, user }) => {
  await userServices(tx).deletePortfolioItem(user.id, input);
  revalidateTag(`profile:${user.id}`, "max");
});
export async function deletePortfolioItem(input: unknown) {
  return withVerifiedAuth(() => remove(input));
}
const reorder = action(
  z.array(z.uuid()).max(12),
  async (input, { tx, user }) => {
    await userServices(tx).reorderPortfolio(user.id, input);
    revalidateTag(`profile:${user.id}`, "max");
  },
);
export async function reorderPortfolio(input: unknown) {
  return withVerifiedAuth(() => reorder(input));
}
const submit = action(empty, async (_input, { tx, user }) =>
  userServices(tx).submitApplication(user.id),
);
export async function submitApplication() {
  return withVerifiedAuth(() => submit({}));
}
export async function resubmitApplication() {
  return submitApplication();
}
const availability = action(availabilitySchema, async (input, { tx, user }) => {
  await userServices(tx).setAvailability(user.id, input);
  revalidateTag(`profile:${user.id}`, "max");
});
export async function setAvailability(input: unknown) {
  return withVerifiedAuth(() => availability(input));
}

const savePreferences = action(
  notificationPreferencesSchema,
  async (input, { tx, user }) => updateNotificationPrefs(user.id, input, tx),
);
export async function updatePreferences(input: unknown) {
  return withVerifiedAuth(() => savePreferences(input));
}
export async function requestDataExport() {
  return withVerifiedAuth(async () => {
    const user = await getSessionUser();
    if (!user || user.status !== "active")
      return { ok: false as const, errorKey: "errors.sessionExpired" };
    return {
      ok: true as const,
      data: await dataRights().requestDataExport(user.id),
    };
  });
}
export async function getDataExportLink(input: unknown) {
  return withVerifiedAuth(async () => {
    const parsed = z.uuid().safeParse(input);
    if (!parsed.success)
      return { ok: false as const, errorKey: "errors.validation" };
    const user = await getSessionUser();
    if (!user || user.status !== "active")
      return { ok: false as const, errorKey: "errors.sessionExpired" };
    const token = await dataRights().exportToken(user.id, parsed.data);
    return {
      ok: true as const,
      data: {
        url: `/api/data-export/${parsed.data}?token=${encodeURIComponent(token)}`,
      },
    };
  });
}
export async function requestAccountDeletion() {
  return withVerifiedAuth(async () => {
    const user = await getSessionUser();
    if (!user || user.status !== "active")
      return { ok: false as const, errorKey: "errors.sessionExpired" };
    const result = await dataRights().requestAccountDeletion(user.id);
    if (result.ok) {
      const client = await createClient();
      await client.auth.signOut({ scope: "global" });
    }
    return result;
  });
}
