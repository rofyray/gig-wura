"use server";
import { headers } from "next/headers";
import { withAuthContext } from "@gigwura/server/auth/context";
import { DomainError, errorCopyKey } from "@gigwura/shared/errors";
import {
  createConciergeRequest,
  messageShortlisted,
} from "@gigwura/server/concierge/index";
import { getVerifiedAuthContext } from "../auth/session";
export async function createRequestAction(_previous: unknown, form: FormData) {
  const ctx = await getVerifiedAuthContext(),
    h = await headers();
  const ip = (
    h.get("x-vercel-forwarded-for") ??
    h.get("x-forwarded-for") ??
    "unknown"
  )
    .split(",")[0]!
    .trim();
  const field = (key: string) => {
    const value = form.get(key);
    return typeof value === "string" ? value : "";
  };
  const raw = {
    need: field("need"),
    name: field("name"),
    phone: field("phone"),
    email: field("email"),
    prefers: field("prefers") as "email" | "call" | "whatsapp",
    categoryId: field("categoryId"),
    budgetHint: field("budgetHint"),
    timelineHint: field("timelineHint"),
    captchaToken: field("cf-turnstile-response"),
  };
  try {
    const run = () =>
      createConciergeRequest(raw, { userId: ctx?.userId ?? null, ip });
    const result = await (ctx ? withAuthContext(ctx, run) : run());
    const number = process.env.SUPPORT_WHATSAPP_NUMBER;
    const whatsapp =
      number && /^\+?[1-9][0-9]{7,14}$/.test(number)
        ? `https://wa.me/${number.replace(/^\+/, "")}?text=${encodeURIComponent(`${result.reference}\n${raw.need}`)}`
        : null;
    return { ok: true as const, ...result, whatsapp, channel: raw.prefers };
  } catch (error) {
    return {
      ok: false as const,
      errorKey:
        error instanceof DomainError
          ? errorCopyKey(error.code)
          : "errors.generic",
    };
  }
}
export async function messageConciergeAction(input: {
  id: string;
  freelancerId: string;
  intent?: "message" | "offer";
}) {
  const ctx = await getVerifiedAuthContext();
  if (!ctx) return { ok: false as const, errorKey: "errors.sessionExpired" };
  try {
    const conversation = await withAuthContext(ctx, () =>
      messageShortlisted(ctx.userId, input.id, input.freelancerId),
    );
    if (input.intent === "offer") {
      const { getT } = await import("@/lib/i18n");
      const { sendMessage } =
        await import("@gigwura/server/messaging/messages");
      const { referenceCode } = await import("@gigwura/server/concierge/index");
      const t = await getT();
      await withAuthContext(ctx, () =>
        sendMessage(
          ctx.userId,
          conversation.id,
          t("concierge.requestOfferMessage", {
            reference: referenceCode(input.id),
          }),
        ),
      );
    }
    return { ok: true as const, id: conversation.id };
  } catch (error) {
    return {
      ok: false as const,
      errorKey:
        error instanceof DomainError
          ? errorCopyKey(error.code)
          : "errors.generic",
    };
  }
}
export async function claimConciergeAction(id: string) {
  const ctx = await getVerifiedAuthContext();
  if (!ctx) return { ok: false as const, errorKey: "errors.sessionExpired" };
  try {
    const { claimConciergeRequest } =
      await import("@gigwura/server/concierge/index");
    await withAuthContext(ctx, () => claimConciergeRequest(id, ctx.userId));
    return { ok: true as const };
  } catch (error) {
    return {
      ok: false as const,
      errorKey:
        error instanceof DomainError
          ? errorCopyKey(error.code)
          : "errors.generic",
    };
  }
}
