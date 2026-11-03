"use client";
import { useActions } from "@/components/auth/Actions";
import { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useT } from "@/hooks/useT";
import {
  Button,
  Input,
  Checkbox,
  OtpInput,
  Sheet,
  Toast,
} from "@/ui/primitives";

import { useAction } from "@/components/auth/useAction";
import { useStepUp } from "@/components/auth/useStepUp";
import { Turnstile } from "@/components/auth/Turnstile";
import { useTurnstileChallenge } from "@/components/auth/useTurnstileChallenge";
import type { OnboardingData } from "@/components/onboarding/load";
import { notif_type } from "@gigwura/shared/enums";
export function Settings({
  data,
  exportRequestId = null,
}: {
  data: OnboardingData;
  exportRequestId?: string | null;
}) {
  const {
    addMode,
    switchMode,
    updatePreferences,
    requestDataExport,
    getDataExportLink,
    requestAccountDeletion,
  } = useActions().users;
  const { saveIdentity } = useActions().onboarding;
  const { changePhone, verifyPhoneChange, signOutAll } = useActions().auth;
  const t = useT(),
    router = useRouter();
  const user = data.user;
  const [name, setName] = useState(user.displayName),
    [phone, setPhone] = useState(user.phoneE164 ?? ""),
    [code, setCode] = useState(""),
    [phonePending, setPhonePending] = useState(false),
    [deleting, setDeleting] = useState(false),
    [confirmation, setConfirmation] = useState(""),
    [message, setMessage] = useState("");
  const captcha = useTurnstileChallenge();
  const prior = user.notificationPrefs as {
    email?: Record<string, boolean>;
    sms?: { money_events?: boolean };
  };
  const [email, setEmail] = useState<Record<string, boolean>>(
      prior.email ?? {},
    ),
    [sms, setSms] = useState(prior.sms?.money_events ?? true);
  const { pending, error, run } = useAction();
  const stepUp = useStepUp("change_phone", useActions().auth);
  const [deletionReasons, setDeletionReasons] = useState<string[]>([]);
  const [downloadUrl, setDownloadUrl] = useState("");
  useEffect(() => {
    let active = true;
    setDownloadUrl("");
    if (exportRequestId)
      run(
        () => getDataExportLink(exportRequestId),
        (result) => {
          if (active) setDownloadUrl(result.url);
        },
      );
    return () => {
      active = false;
    };
  }, [exportRequestId, getDataExportLink, run]);
  const saveMessage = () => setMessage("settings.saved");
  return (
    <section className="gw-flow">
      <h1>{t("settings.title")}</h1>
      <section className="gw-flow-card gw-flow-stack">
        <h2>{t("settings.account")}</h2>
        <Input label={t("settings.name")} value={name} onChange={setName} />
        <Button
          isPending={pending}
          onPress={() =>
            run(() => saveIdentity({ displayName: name }), saveMessage)
          }
        >
          {t("common.action.save")}
        </Button>
        <Input
          label={t("settings.email")}
          value={user.email ?? ""}
          isReadOnly
        />
        <Link href="/reset-password">{t("auth.reset.title")}</Link>
        <Input
          label={t("settings.phone")}
          type="tel"
          inputMode="tel"
          value={phone}
          onChange={setPhone}
        />
        <Turnstile key={captcha.generation} onToken={captcha.onToken} />
        <Button
          tone="outline"
          isDisabled={pending || captcha.waiting || stepUp.state !== "idle"}
          onPress={() => void stepUp.request(captcha.consume())}
        >
          {t("common.action.edit")}
        </Button>
        {phonePending && (
          <>
            <OtpInput
              label={t("auth.otp.title")}
              value={code}
              onChange={setCode}
            />
            <Button
              isPending={pending}
              onPress={() =>
                run(
                  () => verifyPhoneChange({ phone, code }),
                  () => {
                    setPhonePending(false);
                    setCode("");
                    saveMessage();
                    router.refresh();
                  },
                )
              }
            >
              {t("common.action.confirm")}
            </Button>
          </>
        )}
      </section>
      <section className="gw-flow-card gw-flow-stack">
        <h2>{t("settings.modes.label")}</h2>
        {(["client", "freelancer"] as const).map((mode) => {
          const enabled = mode === "client" ? user.isClient : user.isFreelancer;
          return (
            <Button
              key={mode}
              tone="outline"
              isDisabled={pending}
              onPress={() =>
                run<unknown>(
                  () => (enabled ? switchMode(mode) : addMode(mode)),
                  () =>
                    router.push(enabled ? "/dashboard" : `/onboarding/${mode}`),
                )
              }
            >
              {t(
                enabled
                  ? `auth.mode.${mode}.title`
                  : mode === "client"
                    ? "settings.modes.addClient"
                    : "settings.modes.addFreelancer",
              )}
            </Button>
          );
        })}
      </section>
      <section className="gw-flow-card gw-flow-stack">
        <h2 id="notifications">{t("settings.notifications.label")}</h2>
        <p>{t("settings.notifications.email")}</p>
        {notif_type.map((type) => (
          <Checkbox
            key={type}
            isSelected={email[type] ?? true}
            onChange={(checked) => setEmail({ ...email, [type]: checked })}
          >
            {t(`settings.notificationTypes.${type}`)}
          </Checkbox>
        ))}
        <Checkbox isSelected={sms} onChange={setSms}>
          {t("settings.notifications.sms")}
        </Checkbox>
        <p>{t("settings.notifications.smsHint")}</p>
        <Button
          isPending={pending}
          onPress={() =>
            run(
              () => updatePreferences({ email, sms: { money_events: sms } }),
              saveMessage,
            )
          }
        >
          {t("common.action.save")}
        </Button>
      </section>
      <section className="gw-flow-card gw-flow-stack">
        <h2>{t("settings.privacy")}</h2>
        <Link href="/settings/blocked">{t("trust.block.list")}</Link>
        <h3>{t("settings.export.title")}</h3>
        <p>{t("settings.export.body")}</p>
        {downloadUrl && (
          <a
            className="gw-button"
            data-tone="primary"
            href={downloadUrl}
            referrerPolicy="no-referrer"
          >
            {t("settings.export.title")}
          </a>
        )}
        <Button
          tone="outline"
          isPending={pending}
          onPress={() =>
            run(requestDataExport, () =>
              setMessage("onboarding.extra.exportRequested"),
            )
          }
        >
          {t("settings.export.cta")}
        </Button>
        <h3>{t("settings.delete.title")}</h3>
        <p>{t("settings.delete.body")}</p>
        <Button tone="danger" onPress={() => setDeleting(true)}>
          {t("settings.delete.cta")}
        </Button>
        <Button
          tone="outline"
          onPress={() => run(signOutAll, () => router.replace("/sign-in"))}
        >
          {t("onboarding.extra.signOutAll")}
        </Button>
      </section>
      {error && (
        <p role="alert" className="gw-flow-error">
          {t(error)}
        </p>
      )}
      {message && (
        <Toast
          tone={message === "settings.delete.blocked" ? "warning" : "success"}
        >
          {t(message)}
        </Toast>
      )}
      {deletionReasons.length > 0 && (
        <ul className="gw-flow-error">
          {deletionReasons.map((reason) => (
            <li key={reason}>{t(`settings.delete.reasons.${reason}`)}</li>
          ))}
        </ul>
      )}
      {stepUp.error && <p role="alert">{t(stepUp.error)}</p>}
      <Sheet
        title={t("auth.otp.title")}
        closeLabel={t("common.action.close")}
        isOpen={stepUp.state === "code" || stepUp.state === "verifying"}
        onOpenChange={(open) => {
          if (!open) stepUp.cancel();
        }}
      >
        <OtpInput label={t("auth.otp.title")} value={code} onChange={setCode} />
        {stepUp.error && <p role="alert">{t(stepUp.error)}</p>}
        <Button
          isDisabled={stepUp.state === "verifying"}
          onPress={() => {
            void (async () => {
              const token = await stepUp.verify(code);
              if (token)
                run(
                  () => changePhone({ phone, stepUpToken: token }),
                  () => {
                    setPhonePending(true);
                    setCode("");
                  },
                );
            })();
          }}
        >
          {t("common.action.confirm")}
        </Button>
      </Sheet>
      <Sheet
        title={t("settings.delete.title")}
        closeLabel={t("common.action.close")}
        isOpen={deleting}
        onOpenChange={setDeleting}
      >
        <p>{t("settings.delete.body")}</p>
        <Input
          label={t("settings.delete.confirm")}
          value={confirmation}
          onChange={setConfirmation}
        />
        <Button
          tone="danger"
          isDisabled={confirmation !== "DELETE" || pending}
          onPress={() =>
            run(requestAccountDeletion, (result) => {
              if (result.ok) router.replace("/sign-in");
              else {
                setMessage("settings.delete.blocked");
                setDeletionReasons(result.reasons);
                setDeleting(false);
              }
            })
          }
        >
          {t("settings.delete.cta")}
        </Button>
      </Sheet>
    </section>
  );
}
