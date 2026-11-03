"use server";
import { z } from "zod";
import { DomainError, errorCopyKey } from "@gigwura/shared/errors";
import {
  issueStepUpToken,
  normalizePhone,
  requireStepUp,
  stepUpPurposes,
} from "@gigwura/server/auth/index";
import { createClient } from "../../lib/supabase/server";
import { withVerifiedAuth, syncVerifiedContact } from "./session";
import { getPostAuthRedirect } from "@gigwura/server/users/index";
const captcha = z.string().min(1).max(4096).optional();
const credentials = z.strictObject({
  email: z.email(),
  password: z.string().min(12).max(256),
  captchaToken: captcha,
});
function callback(path = "/auth/callback") {
  const base = process.env.APP_BASE_URL;
  if (!base) throw new Error("APP_BASE_URL is required");
  const url = new URL(path, base);
  if (
    url.protocol !== "https:" &&
    !["localhost", "127.0.0.1"].includes(url.hostname)
  )
    throw new Error("Invalid auth origin");
  return url.toString();
}
function checkCaptcha(token?: string) {
  if (
    process.env.VERCEL_ENV &&
    process.env.NEXT_PUBLIC_DEMO_MODE !== "true" &&
    !token
  )
    throw new DomainError("VALIDATION");
}
async function safe<T>(run: () => Promise<T>) {
  try {
    return { ok: true as const, data: await run() };
  } catch (error) {
    return {
      ok: false as const,
      errorKey:
        error instanceof DomainError
          ? errorCopyKey(error.code)
          : error instanceof z.ZodError
            ? "errors.validation"
            : "errors.generic",
    };
  }
}
export async function signUpEmail(input: unknown) {
  return safe(async () => {
    const value = credentials.parse(input);
    checkCaptcha(value.captchaToken);
    const client = await createClient();
    const result = await client.auth.signUp({
      email: value.email,
      password: value.password,
      options: {
        emailRedirectTo: callback(),
        ...(value.captchaToken ? { captchaToken: value.captchaToken } : {}),
      },
    });
    if (result.error) throw new DomainError("VALIDATION");
    return { confirmationRequired: !result.data.session };
  });
}
export async function signInEmail(input: unknown) {
  return safe(async () => {
    const value = credentials
      .extend({ password: z.string().min(1).max(256) })
      .parse(input);
    checkCaptcha(value.captchaToken);
    const client = await createClient();
    const result = await client.auth.signInWithPassword({
      email: value.email,
      password: value.password,
      options: value.captchaToken ? { captchaToken: value.captchaToken } : {},
    });
    if (result.error) throw new DomainError("UNAUTHENTICATED");
    await syncVerifiedContact();
    return { redirect: await getPostAuthRedirect(result.data.user.id) };
  });
}
export async function requestPhoneOtp(input: unknown) {
  return safe(async () => {
    const value = z
      .strictObject({
        phone: z.string(),
        captchaToken: captcha,
        createAccount: z.boolean().default(false),
      })
      .parse(input);
    checkCaptcha(value.captchaToken);
    const client = await createClient();
    const { error } = await client.auth.signInWithOtp({
      phone: normalizePhone(value.phone),
      options: {
        shouldCreateUser: value.createAccount,
        ...(value.captchaToken ? { captchaToken: value.captchaToken } : {}),
      },
    });
    if (error)
      throw new DomainError(
        error.status === 429 ? "RATE_LIMITED" : "VALIDATION",
      );
    return {};
  });
}
export async function verifyPhoneOtp(input: unknown) {
  return safe(async () => {
    const value = z
      .strictObject({ phone: z.string(), code: z.string().regex(/^\d{6}$/) })
      .parse(input);
    const client = await createClient();
    const { data, error } = await client.auth.verifyOtp({
      phone: normalizePhone(value.phone),
      token: value.code,
      type: "sms",
    });
    if (error || !data.user) throw new DomainError("VALIDATION");
    await syncVerifiedContact();
    return { redirect: await getPostAuthRedirect(data.user.id) };
  });
}
export async function signInGoogle() {
  return safe(async () => {
    const client = await createClient();
    const { data, error } = await client.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: callback(), skipBrowserRedirect: true },
    });
    if (error || !data.url) throw new DomainError("VALIDATION");
    return { url: data.url };
  });
}
export async function requestPasswordReset(input: unknown) {
  return safe(async () => {
    const value = z
      .strictObject({ email: z.email(), captchaToken: captcha })
      .parse(input);
    checkCaptcha(value.captchaToken);
    const client = await createClient();
    const { error } = await client.auth.resetPasswordForEmail(value.email, {
      redirectTo: callback("/auth/callback?next=reset"),
      ...(value.captchaToken ? { captchaToken: value.captchaToken } : {}),
    });
    if (error) throw new DomainError("RATE_LIMITED");
    return {};
  });
}
export async function updatePassword(input: unknown) {
  return safe(async () => {
    const value = z
      .strictObject({
        password: z.string().min(12).max(256),
        nonce: z.string().optional(),
      })
      .parse(input);
    const client = await createClient();
    const { data, error: authError } = await client.auth.getUser();
    if (authError || !data.user) throw new DomainError("UNAUTHENTICATED");
    const { error } = await client.auth.updateUser({
      password: value.password,
      ...(value.nonce ? { nonce: value.nonce } : {}),
    });
    if (error) throw new DomainError("VALIDATION");
    return {};
  });
}
export async function requestStepUp(input: unknown) {
  return safe(async () => {
    const value = z
      .strictObject({ purpose: z.enum(stepUpPurposes), captchaToken: captcha })
      .parse(input);
    checkCaptcha(value.captchaToken);
    const client = await createClient();
    const { data, error } = await client.auth.getUser();
    if (error || !data.user) throw new DomainError("UNAUTHENTICATED");
    const options = {
      shouldCreateUser: false,
      ...(value.captchaToken ? { captchaToken: value.captchaToken } : {}),
    };
    const result =
      data.user.phone_confirmed_at && data.user.phone
        ? await client.auth.signInWithOtp({
            phone: normalizePhone(data.user.phone),
            options,
          })
        : data.user.email_confirmed_at && data.user.email
          ? await client.auth.signInWithOtp({ email: data.user.email, options })
          : null;
    if (!result || result.error) throw new DomainError("STEP_UP_REQUIRED");
    return { channel: data.user.phone_confirmed_at ? "sms" : "email" };
  });
}
export async function verifyStepUp(input: unknown) {
  return safe(async () => {
    const value = z
      .strictObject({
        purpose: z.enum(stepUpPurposes),
        code: z.string().regex(/^\d{6}$/),
      })
      .parse(input);
    const client = await createClient();
    const { data, error } = await client.auth.getUser();
    if (error || !data.user) throw new DomainError("UNAUTHENTICATED");
    const user = data.user;
    const result =
      user.phone_confirmed_at && user.phone
        ? await client.auth.verifyOtp({
            phone: normalizePhone(user.phone),
            token: value.code,
            type: "sms",
          })
        : user.email_confirmed_at && user.email
          ? await client.auth.verifyOtp({
              email: user.email,
              token: value.code,
              type: "email",
            })
          : null;
    if (!result || result.error || result.data.user?.id !== user.id)
      throw new DomainError("STEP_UP_REQUIRED");
    return withVerifiedAuth(async () => ({
      token: await issueStepUpToken(user.id, value.purpose),
    }));
  });
}
export async function changePhone(input: unknown) {
  return safe(async () => {
    const value = z
      .strictObject({ phone: z.string(), stepUpToken: z.string().optional() })
      .parse(input);
    return withVerifiedAuth(async () => {
      const client = await createClient();
      const { data, error } = await client.auth.getUser();
      if (error || !data.user) throw new DomainError("UNAUTHENTICATED");
      await requireStepUp(data.user.id, "change_phone");
      const result = await client.auth.updateUser({
        phone: normalizePhone(value.phone),
      });
      if (result.error) throw new DomainError("VALIDATION");
      return { verificationRequired: true };
    }, value.stepUpToken);
  });
}
export async function signOutAll() {
  return safe(async () => {
    const client = await createClient();
    const { error } = await client.auth.signOut({ scope: "global" });
    if (error) throw new DomainError("UNAUTHENTICATED");
    return {};
  });
}

export async function verifyPhoneChange(input: unknown) {
  return safe(async () => {
    const value = z
      .strictObject({ phone: z.string(), code: z.string().regex(/^\d{6}$/) })
      .parse(input);
    const client = await createClient();
    const prior = await client.auth.getUser();
    if (prior.error || !prior.data.user)
      throw new DomainError("UNAUTHENTICATED");
    const { data, error } = await client.auth.verifyOtp({
      phone: normalizePhone(value.phone),
      token: value.code,
      type: "phone_change",
    });
    if (error || data.user?.id !== prior.data.user.id)
      throw new DomainError("VALIDATION");
    await syncVerifiedContact();
    return {};
  });
}
