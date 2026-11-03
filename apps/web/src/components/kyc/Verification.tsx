"use client";
import { useActions } from "@/components/auth/Actions";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useT } from "@/hooks/useT";
import { Button, Checkbox, Input, Sheet } from "@/ui/primitives";

import { useAction } from "@/components/auth/useAction";
import { createClient } from "@/lib/supabase/browser";
import { useSmileIdSdk } from "./useSmileIdSdk";
import { createSmileCaptureConfig } from "./smileContract";
type Session = {
  verificationId: string;
  token: string;
  sdk: "smileid-web" | "mock";
};
import type { getMyVerificationStatus } from "@/server/kyc/actions";
type Status = Extract<
  Awaited<ReturnType<typeof getMyVerificationStatus>>,
  { ok: true }
>["data"];
const reasons: Record<string, string> = {
  spoof: "livenessFailed",
  face_mismatch: "faceNoMatch",
  id_not_found: "idNotFound",
  unusable_image: "retakeSelfie",
  service_unavailable: "providerDown",
};
export function Verification({
  userId,
  name,
  environment,
  partnerId,
}: {
  userId: string;
  name: string;
  environment: "live" | "sandbox";
  partnerId: string;
}) {
  const {
    startVerification,
    markSubmitted,
    abandonVerification,
    getMyVerificationStatus,
  } = useActions().kyc;
  const t = useT();
  const [step, setStep] = useState<
      "why" | "consent" | "details" | "capture" | "checking" | "result"
    >("why"),
    [consent, setConsent] = useState(false),
    [idNumber, setId] = useState(""),
    [givenNames, setGiven] = useState(name.split(" ").slice(0, -1).join(" ")),
    [lastName, setLast] = useState(name.split(" ").at(-1) ?? ""),
    [session, setSession] = useState<Session | null>(null),
    [status, setStatus] = useState<Status | null>(null),
    [cameraError, setCameraError] = useState(false);
  const { error, pending, run, setError } = useAction();
  const sdk = useSmileIdSdk(
    step === "capture" && session?.sdk === "smileid-web",
  );
  const [pendingJob, setPendingJob] = useState<{
    verificationId: string;
    providerJobId: string;
  } | null>(null);
  const launched = useRef<string | null>(null);
  const submitted = useRef(false);
  const refresh = useCallback(async () => {
    const result = await getMyVerificationStatus({});
    if (result.ok) {
      setStatus(result.data);
      if (
        ["verified", "failed", "manual_review", "expired"].includes(
          result.data.status,
        )
      )
        setStep("result");
      else if (result.data.status === "pending") setStep("checking");
    } else setError(result.errorKey);
  }, [setError]);
  useEffect(() => {
    void refresh();
  }, [refresh]);
  useEffect(() => {
    if (step !== "checking") return;
    const client = createClient();
    const channel = client
      .channel(`kyc:${userId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "notifications",
          filter: `user_id=eq.${userId}`,
        },
        () => void refresh(),
      )
      .subscribe();
    const timer = setInterval(() => void refresh(), 10000);
    return () => {
      clearInterval(timer);
      void client.removeChannel(channel);
    };
  }, [step, userId, refresh]);
  const close = useCallback(() => {
    if (!session || submitted.current) return;
    run(
      () => abandonVerification({ verificationId: session.verificationId }),
      () => {
        setSession(null);
        setStep("details");
        launched.current = null;
      },
    );
  }, [session, run]);
  useEffect(() => {
    if (
      sdk !== "ready" ||
      step !== "capture" ||
      session?.sdk !== "smileid-web" ||
      launched.current === session.verificationId
    )
      return;
    launched.current = session.verificationId;
    window.SmileIdentity?.(
      createSmileCaptureConfig({
        token: session.token,
        environment,
        partnerId,
        origin: location.origin,
        verificationId: session.verificationId,
        userId,
        isCurrent: () => launched.current === session.verificationId,
        submitted: (jobId) => {
          submitted.current = true;
          const job = {
            verificationId: session.verificationId,
            providerJobId: jobId,
          };
          setPendingJob(job);
          setStep("checking");
          run(
            () =>
              markSubmitted({
                verificationId: session.verificationId,
                providerJobId: jobId,
              }),
            () => {
              setPendingJob(null);
              setId("");
              setStep("checking");
              void refresh();
            },
          );
        },
        close,
        error: () => {
          setCameraError(true);
          setError("kyc.result.providerDown");
        },
      }),
    );
  }, [
    sdk,
    step,
    session,
    environment,
    partnerId,
    userId,
    close,
    run,
    refresh,
    setError,
  ]);
  const failure = status?.verification?.checks as
    { reason?: string } | undefined;
  return (
    <section className="gw-flow">
      <h1>
        {t(
          step === "why"
            ? "kyc.why.title"
            : step === "consent"
              ? "kyc.consent.title"
              : step === "details"
                ? "kyc.details.title"
                : step === "capture"
                  ? "kyc.selfie.title"
                  : step === "checking"
                    ? "kyc.checking.title"
                    : "kyc.why.title",
        )}
      </h1>
      <div className="gw-flow-card gw-flow-stack">
        {step === "why" && (
          <>
            <p>{t("kyc.why.body")}</p>
            <p>{t("kyc.why.privacy")}</p>
            <p>{t("kyc.why.time")}</p>
            <Button
              isDisabled={status?.status === "initiated"}
              onPress={() => setStep("consent")}
            >
              {t("kyc.why.cta")}
            </Button>
            {status?.status === "initiated" && status.verification && (
              <Button
                onPress={() =>
                  run(
                    () =>
                      abandonVerification({
                        verificationId: status.verification!.id,
                      }),
                    () => {
                      setStatus(null);
                      setStep("consent");
                    },
                  )
                }
              >
                {t("kyc.result.tryAgain")}
              </Button>
            )}
          </>
        )}
        {step === "consent" && (
          <>
            <p>{t("kyc.consent.body")}</p>
            <Checkbox isSelected={consent} onChange={setConsent}>
              {t.rich("kyc.consent.checkbox", {
                privacy: (chunks) => (
                  <Link href="/legal/privacy">{chunks}</Link>
                ),
              })}
            </Checkbox>
            <Button isDisabled={!consent} onPress={() => setStep("details")}>
              {t("kyc.consent.cta")}
            </Button>
          </>
        )}
        {step === "details" && (
          <form
            className="gw-flow-stack"
            onSubmit={(e) => {
              e.preventDefault();
              run(
                () =>
                  startVerification({
                    idNumber,
                    givenNames,
                    lastName,
                    consent,
                  }),
                (data) => {
                  setSession(data);
                  submitted.current = false;
                  setStep("capture");
                },
              );
            }}
          >
            <Input
              label={t("kyc.details.number")}
              hint={t("kyc.details.numberHint")}
              value={idNumber}
              onChange={(v) => setId(v.toUpperCase())}
              autoComplete="off"
              isRequired
              maxLength={15}
            />
            <Input
              label={t("kyc.details.givenNames")}
              hint={t("kyc.details.namesHint")}
              value={givenNames}
              onChange={setGiven}
              isRequired
            />
            <Input
              label={t("kyc.details.lastName")}
              value={lastName}
              onChange={setLast}
              isRequired
            />
            {!consent && (
              <Checkbox isSelected={consent} onChange={setConsent}>
                {t.rich("kyc.consent.checkbox", {
                  privacy: (chunks) => (
                    <Link href="/legal/privacy">{chunks}</Link>
                  ),
                })}
              </Checkbox>
            )}
            <Button type="submit" isDisabled={!consent} isPending={pending}>
              {t("kyc.selfie.cta")}
            </Button>
          </form>
        )}
        {step === "checking" && (
          <>
            <p role="status">{t("kyc.checking.body")}</p>
            {pendingJob && error && (
              <Button
                isPending={pending}
                onPress={() =>
                  run(
                    () => markSubmitted(pendingJob),
                    () => {
                      setPendingJob(null);
                      setId("");
                      void refresh();
                    },
                  )
                }
              >
                {t("common.action.tryAgain")}
              </Button>
            )}
            <Link href="/onboarding/freelancer">
              {t("common.action.continue")}
            </Link>
          </>
        )}
        {step === "result" && (
          <>
            <p role="status">
              {t(
                status?.status === "verified"
                  ? "kyc.result.verified"
                  : status?.status === "manual_review"
                    ? "kyc.result.review"
                    : `kyc.result.${reasons[failure?.reason ?? ""] ?? "providerDown"}`,
              )}
            </p>
            {status?.status !== "verified" && (
              <p>
                {t("kyc.result.attemptsLeft", {
                  count: status?.attemptsRemaining ?? 0,
                })}
              </p>
            )}
            {status?.status !== "verified" &&
              status?.status !== "manual_review" &&
              (status?.attemptsRemaining ?? 0) > 0 && (
                <Button onPress={() => setStep("details")}>
                  {t("kyc.result.tryAgain")}
                </Button>
              )}
            <Link href="/onboarding/freelancer">
              {t("common.action.continue")}
            </Link>
          </>
        )}
        {cameraError && <p role="alert">{t("kyc.selfie.cameraBlocked")}</p>}
        {error && (
          <p role="alert" className="gw-flow-error">
            {t(error)}
          </p>
        )}
        {sdk === "error" && (
          <>
            <p role="alert">{t("kyc.result.providerDown")}</p>
            <Button onPress={close}>{t("common.action.back")}</Button>
          </>
        )}
      </div>
      <Sheet
        title={t("kyc.selfie.title")}
        closeLabel={t("common.action.close")}
        isOpen={step === "capture"}
        onOpenChange={(open) => {
          if (!open) close();
        }}
      >
        <div className="gw-flow-stack">
          <p>{t("kyc.selfie.tip1")}</p>
          <p>{t("kyc.selfie.tip2")}</p>
          <p>{t("kyc.selfie.tip3")}</p>
          {session?.sdk === "mock" &&
            (process.env.NODE_ENV !== "production" ||
              process.env.NEXT_PUBLIC_DEMO_MODE === "true") && (
              <Button
                isPending={pending}
                onPress={() =>
                  run(
                    async () => {
                      const marked = await markSubmitted({
                        verificationId: session.verificationId,
                        providerJobId: `mock_${session.verificationId}`,
                      });
                      if (!marked.ok) return marked;
                      submitted.current = true;
                      setStep("checking");
                      const response = await fetch(
                        "/api/dev/kyc-mock-complete",
                        {
                          method: "POST",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({
                            verificationId: session.verificationId,
                            idNumber,
                            givenNames,
                            lastName,
                            consent,
                          }),
                        },
                      );
                      if (!response.ok)
                        return {
                          ok: false as const,
                          errorKey: "kyc.result.providerDown",
                        };
                      return { ok: true as const, data: {} };
                    },
                    () => {
                      setId("");
                      setStep("checking");
                      void refresh();
                    },
                  )
                }
              >
                {t("onboarding.extra.simulateCapture")}
              </Button>
            )}
          {session?.sdk === "smileid-web" && sdk === "idle" && (
            <p role="status">{t("common.label.loading")}</p>
          )}
          {sdk === "error" && (
            <p role="alert">{t("kyc.result.providerDown")}</p>
          )}
          {error && <p role="alert">{t(error)}</p>}
          <Button tone="outline" isDisabled={pending} onPress={close}>
            {t("common.action.cancel")}
          </Button>
        </div>
      </Sheet>
    </section>
  );
}
