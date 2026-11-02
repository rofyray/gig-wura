"use client";
import { useNonce } from "@/components/auth/Nonce";
import { useEffect, useState } from "react";
export const SMILE_SCRIPT =
  "https://cdn.usesmileid.com/inline/v12/js/script.min.js";
import type { SmileConfig } from "./smileContract";
declare global {
  interface Window {
    SmileIdentity?: (config: SmileConfig) => void;
  }
}
/** Loaded only while the real capture step is mounted. No identity images cross our app. */
export function useSmileIdSdk(enabled: boolean) {
  const nonce = useNonce();
  const [state, setState] = useState<"idle" | "ready" | "error">("idle");
  useEffect(() => {
    if (!enabled) return;
    if (window.SmileIdentity) {
      setState("ready");
      return;
    }
    const script = document.createElement("script");
    script.src = SMILE_SCRIPT;
    script.nonce = nonce;
    script.async = true;
    script.onload = () => setState(window.SmileIdentity ? "ready" : "error");
    script.onerror = () => setState("error");
    document.body.append(script);
    return () => {
      script.onload = null;
      script.onerror = null;
      script.remove();
    };
  }, [enabled, nonce]);
  return state;
}
