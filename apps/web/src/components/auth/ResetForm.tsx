"use client";
import { useActions } from "@/components/auth/Actions";
import { useState } from "react";
import Link from "next/link";
import { useT } from "@/hooks/useT";
import { Button, Input } from "@/ui/primitives";

import { Turnstile } from "./Turnstile";
import { useTurnstileChallenge } from "./useTurnstileChallenge";
import { useAction } from "./useAction";
export function ResetForm({ confirm = false }: { confirm?: boolean }) {
  const { requestPasswordReset, updatePassword } = useActions().auth;
  const t = useT();
  const [value, setValue] = useState(""),
    [done, setDone] = useState(false);
  const captcha = useTurnstileChallenge();
  const { pending, error, run } = useAction();
  return (
    <>
      <h1>{t("auth.reset.title")}</h1>
      <p>{t("auth.reset.body")}</p>
      {done ? (
        <div role="status" className="gw-flow-card">
          <p>{t(confirm ? "auth.reset.done" : "auth.reset.sent")}</p>
          {confirm && (
            <Link href="/dashboard">{t("common.action.continue")}</Link>
          )}
        </div>
      ) : (
        <form
          className="gw-flow-card gw-flow-stack"
          onSubmit={(e) => {
            e.preventDefault();
            if (pending || (!confirm && captcha.waiting)) return;
            const captchaToken = confirm ? undefined : captcha.consume();
            run(
              () =>
                confirm
                  ? updatePassword({ password: value })
                  : requestPasswordReset({
                      email: value,
                      ...(captchaToken ? { captchaToken } : {}),
                    }),
              () => setDone(true),
            );
          }}
        >
          <Input
            label={t(
              confirm ? "auth.reset.newPassword" : "auth.signUp.emailLabel",
            )}
            type={confirm ? "password" : "email"}
            autoComplete={confirm ? "new-password" : "email"}
            {...(confirm ? { minLength: 12 } : {})}
            value={value}
            onChange={setValue}
            isRequired
          />
          {!confirm && (
            <Turnstile key={captcha.generation} onToken={captcha.onToken} />
          )}{" "}
          {error && (
            <p role="alert" className="gw-flow-error">
              {t(error)}
            </p>
          )}
          <Button
            type="submit"
            isPending={pending}
            isDisabled={!confirm && captcha.waiting}
          >
            {t(confirm ? "common.action.save" : "auth.reset.cta")}
          </Button>
        </form>
      )}
    </>
  );
}
