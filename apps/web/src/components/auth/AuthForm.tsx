"use client";
import { useActions } from "@/components/auth/Actions";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useT } from "@/hooks/useT";
import { Button, Input } from "@/ui/primitives";

import { useAction, type Result } from "./useAction";
import { Turnstile } from "./Turnstile";
import { useTurnstileChallenge } from "./useTurnstileChallenge";
export function AuthForm({
  signup = false,
  returnTo = null,
}: {
  signup?: boolean;
  returnTo?: string | null;
}) {
  const { rememberAuthContinuation } = useActions().onboarding;
  async function continueWith<T>(operation: () => Promise<T>) {
    if (returnTo) {
      const remembered = await rememberAuthContinuation(returnTo);
      if (!remembered.ok) throw new Error("Invalid continuation");
    }
    return operation();
  }
  const { signUpEmail, signInEmail, requestPhoneOtp, signInGoogle } =
    useActions().auth;
  const t = useT(),
    router = useRouter();
  const demoMode = process.env.NEXT_PUBLIC_DEMO_MODE === "true";
  const [method, setMethod] = useState<"phone" | "email">(
    demoMode ? "email" : "phone",
  );
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const captcha = useTurnstileChallenge();
  const [sent, setSent] = useState(false);
  const { pending, error, run } = useAction();
  return (
    <>
      <h1>{t(signup ? "auth.signUp.title" : "auth.signIn.title")}</h1>
      <p>{t(signup ? "auth.signUp.subtitle" : "auth.signIn.subtitle")}</p>
      <form
        className="gw-flow-card gw-flow-stack"
        onSubmit={(e) => {
          e.preventDefault();
          if (pending || captcha.waiting) return;
          const captchaToken = captcha.consume();
          if (method === "phone")
            run(
              () =>
                continueWith(() =>
                  requestPhoneOtp({
                    phone,
                    createAccount: signup,
                    ...(captchaToken ? { captchaToken } : {}),
                  }),
                ),
              () => {
                sessionStorage.setItem(
                  "gw-otp",
                  JSON.stringify({
                    phone,
                    signup,
                    sentAt: Date.now(),
                    requests: 1,
                  }),
                );
                router.push("/verify-otp");
              },
            );
          else
            run<{ confirmationRequired: boolean } | { redirect: string }>(
              () =>
                continueWith<
                  Result<
                    { confirmationRequired: boolean } | { redirect: string }
                  >
                >(() =>
                  signup
                    ? signUpEmail({
                        email,
                        password,
                        ...(captchaToken ? { captchaToken } : {}),
                      })
                    : signInEmail({
                        email,
                        password,
                        ...(captchaToken ? { captchaToken } : {}),
                      }),
                ),
              (data) => {
                if ("redirect" in data) router.push("/onboarding/continue");
                else if (data.confirmationRequired) setSent(true);
                else router.push("/onboarding/continue");
              },
            );
        }}
      >
        {method === "phone" ? (
          <Input
            label={t("auth.signUp.phoneLabel")}
            hint={t("auth.signUp.phoneHint")}
            placeholder={t("auth.signUp.phonePlaceholder")}
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            value={phone}
            onChange={setPhone}
            isRequired
          />
        ) : (
          <>
            <Input
              label={t("auth.signUp.emailLabel")}
              type="email"
              autoComplete="email"
              value={email}
              onChange={setEmail}
              isRequired
            />
            <Input
              label={t("auth.signUp.passwordLabel")}
              {...(signup ? { hint: t("auth.signUp.passwordHint") } : {})}
              type="password"
              autoComplete={signup ? "new-password" : "current-password"}
              minLength={signup ? 12 : 1}
              value={password}
              onChange={setPassword}
              isRequired
            />
            {!signup && (
              <Link href="/reset-password">{t("auth.signIn.forgot")}</Link>
            )}
          </>
        )}
        <Turnstile key={captcha.generation} onToken={captcha.onToken} />
        {error && (
          <p role="alert" className="gw-flow-error">
            {t(error)}
          </p>
        )}
        {sent && <p role="status">{t("onboarding.extra.emailConfirmation")}</p>}
        <Button type="submit" isPending={pending} isDisabled={captcha.waiting}>
          {t(
            method === "phone"
              ? "auth.signUp.withPhone"
              : signup
                ? "common.action.signUp"
                : "common.action.signIn",
          )}
        </Button>
        {!demoMode && (
          <>
            <Button
              tone="outline"
              onPress={() => setMethod(method === "phone" ? "email" : "phone")}
            >
              {t(
                method === "phone"
                  ? "auth.signUp.withEmail"
                  : "auth.signUp.withPhone",
              )}
            </Button>
            <Button
              tone="outline"
              isDisabled={pending}
              onPress={() =>
                run(
                  () => continueWith(signInGoogle),
                  ({ url }) => {
                    window.location.assign(url);
                  },
                )
              }
            >
              {t("auth.signUp.withGoogle")}
            </Button>
          </>
        )}
      </form>
      {signup && (
        <p className="gw-flow-terms">
          {t.rich("auth.signUp.terms", {
            terms: (chunks) => <Link href="/legal/terms">{chunks}</Link>,
            privacy: (chunks) => <Link href="/legal/privacy">{chunks}</Link>,
          })}
        </p>
      )}
      <p>
        {t.rich(signup ? "auth.signUp.haveAccount" : "auth.signIn.noAccount", {
          link: (chunks) => (
            <Link
              href={`${signup ? "/sign-in" : "/sign-up"}${returnTo ? `?next=${encodeURIComponent(returnTo)}` : ""}`}
            >
              {chunks}
            </Link>
          ),
        })}
      </p>
    </>
  );
}
