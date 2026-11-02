"use client";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { Button, OtpInput, Sheet } from "@/ui/primitives";
import { useStepUp } from "@/components/auth/useStepUp";
import { Turnstile } from "@/components/auth/Turnstile";
import { useTurnstileChallenge } from "@/components/auth/useTurnstileChallenge";
export type StepUpActions = Parameters<typeof useStepUp>[1];
export function StepUpPayment({
  actions,
  purpose,
  label,
  disabled = false,
  onVerified,
}: {
  actions: StepUpActions;
  purpose: "withdrawal" | "payout_method";
  label: string;
  disabled?: boolean;
  onVerified: (token: string) => Promise<void>;
}) {
  const t = useTranslations(),
    step = useStepUp(purpose, actions),
    captcha = useTurnstileChallenge(),
    [code, setCode] = useState(""),
    [busy, setBusy] = useState(false);
  return (
    <div className="pay-stack">
      <Turnstile key={captcha.generation} onToken={captcha.onToken} />
      <Button
        tone="money"
        isDisabled={
          disabled || busy || captcha.waiting || step.state !== "idle"
        }
        onPress={() => {
          setCode("");
          void step.request(captcha.consume());
        }}
      >
        {label}
      </Button>
      {step.error && <p role="alert">{t(step.error)}</p>}
      <Sheet
        title={t("auth.otp.title")}
        closeLabel={t("common.action.close")}
        isOpen={step.state === "code" || step.state === "verifying"}
        onOpenChange={(open) => {
          if (!open) step.cancel();
        }}
      >
        <p>{t("wallet.otp.hint")}</p>
        <OtpInput label={t("auth.otp.title")} value={code} onChange={setCode} />
        {step.error && <p role="alert">{t(step.error)}</p>}
        <Button
          isDisabled={step.state === "verifying" || code.length !== 6}
          onPress={() =>
            void (async () => {
              const token = await step.verify(code);
              if (token) {
                setBusy(true);
                try {
                  await onVerified(token);
                } finally {
                  setBusy(false);
                }
              }
            })()
          }
        >
          {t("common.action.confirm")}
        </Button>
      </Sheet>
    </div>
  );
}
