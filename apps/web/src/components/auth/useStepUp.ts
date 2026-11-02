"use client";
import type { requestStepUp, verifyStepUp } from "@/server/auth/actions";
import { useState } from "react";
import type { stepUpPurposes } from "@gigwura/server/auth/stepUp";

/** Headless challenge: consumers render an accessible sheet and use the returned token once. */
export function useStepUp(
  purpose: (typeof stepUpPurposes)[number],
  actions: {
    requestStepUp: typeof requestStepUp;
    verifyStepUp: typeof verifyStepUp;
  },
) {
  const { requestStepUp, verifyStepUp } = actions;
  const [state, setState] = useState<"idle" | "sending" | "code" | "verifying">(
    "idle",
  );
  const [error, setError] = useState("");
  async function request(captchaToken?: string) {
    setError("");
    setState("sending");
    try {
      const result = await requestStepUp({
        purpose,
        ...(captchaToken ? { captchaToken } : {}),
      });
      if (!result.ok) {
        setError(result.errorKey);
        setState("idle");
        return false;
      }
      setState("code");
      return true;
    } catch {
      setError("errors.generic");
      setState("idle");
      return false;
    }
  }
  async function verify(code: string) {
    setError("");
    setState("verifying");
    try {
      const result = await verifyStepUp({ purpose, code });
      if (!result.ok) {
        setError(result.errorKey);
        setState("code");
        return null;
      }
      setState("idle");
      return result.data.token;
    } catch {
      setError("errors.generic");
      setState("code");
      return null;
    }
  }
  return {
    state,
    error,
    request,
    verify,
    cancel: () => {
      setState("idle");
      setError("");
    },
  };
}
