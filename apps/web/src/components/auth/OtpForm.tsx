"use client";
import { useActions } from "@/components/auth/Actions";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useT } from "@/hooks/useT";
import { Button, OtpInput } from "@/ui/primitives";

import { useAction } from "./useAction";
import { Turnstile } from "./Turnstile";
import { useTurnstileChallenge } from "./useTurnstileChallenge";
type Challenge = {
  phone: string;
  signup: boolean;
  sentAt: number;
  requests: number;
};
export function OtpForm() {
  const { requestPhoneOtp, verifyPhoneOtp } = useActions().auth;
  const t = useT(),
    router = useRouter();
  const [challenge, setChallenge] = useState<Challenge | null>(null),
    [code, setCode] = useState(""),
    [now, setNow] = useState(() => Date.now());
  const captcha = useTurnstileChallenge();
  const { pending, error, run } = useAction();
  useEffect(() => {
    try {
      const value = JSON.parse(
        sessionStorage.getItem("gw-otp") ?? "null",
      ) as Challenge | null;
      if (
        value &&
        typeof value.phone === "string" &&
        Number.isFinite(value.sentAt) &&
        Number.isInteger(value.requests)
      )
        setChallenge(value);
    } catch {
      /* A stale challenge returns to the sign-in screen. */
    }
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const remaining = challenge
    ? Math.max(
        0,
        Math.ceil(
          (challenge.sentAt +
            (challenge.requests === 1 ? 30000 : 60000) -
            now) /
            1000,
        ),
      )
    : 0;
  return (
    <>
      <h1>{t("auth.otp.title")}</h1>
      {challenge ? (
        <>
          <p>{t("auth.otp.body", { phone: challenge.phone })}</p>
          <form
            className="gw-flow-card gw-flow-stack"
            onSubmit={(e) => {
              e.preventDefault();
              run(
                () => verifyPhoneOtp({ phone: challenge.phone, code }),
                () => {
                  sessionStorage.removeItem("gw-otp");
                  router.replace("/onboarding/continue");
                },
              );
            }}
          >
            <OtpInput
              label={t("auth.otp.title")}
              value={code}
              onChange={setCode}
              isRequired
            />
            <Turnstile key={captcha.generation} onToken={captcha.onToken} />
            {error && (
              <p role="alert" className="gw-flow-error">
                {t(error)}
              </p>
            )}
            <Button type="submit" isPending={pending}>
              {t("common.action.continue")}
            </Button>
            <Button
              tone="outline"
              isDisabled={
                pending ||
                captcha.waiting ||
                remaining > 0 ||
                challenge.requests >= 3
              }
              onPress={() => {
                const captchaToken = captcha.consume();
                run(
                  () =>
                    requestPhoneOtp({
                      phone: challenge.phone,
                      createAccount: challenge.signup,
                      ...(captchaToken ? { captchaToken } : {}),
                    }),
                  () => {
                    const next = {
                      ...challenge,
                      requests: challenge.requests + 1,
                      sentAt: Date.now(),
                    };
                    setChallenge(next);
                    sessionStorage.setItem("gw-otp", JSON.stringify(next));
                  },
                );
              }}
            >
              {remaining
                ? t("auth.otp.resendIn", { seconds: remaining })
                : t("auth.otp.resend")}
            </Button>
            {challenge.requests >= 3 && (
              <p>{t("auth.error.tooManyCodes", { minutes: 10 })}</p>
            )}
          </form>
        </>
      ) : (
        <p>{t("errors.sessionExpired")}</p>
      )}
      <p>
        {t.rich("auth.otp.wrongNumber", {
          link: (chunks) => (
            <Link href={challenge?.signup ? "/sign-up" : "/sign-in"}>
              {chunks}
            </Link>
          ),
        })}
      </p>
    </>
  );
}
