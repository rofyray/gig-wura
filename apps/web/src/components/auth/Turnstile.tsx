"use client";
import { useNonce } from "./Nonce";
import Script from "next/script";
import { useRef, useEffect, useState } from "react";
import { useT } from "@/hooks/useT";
declare global {
  interface Window {
    turnstile?: {
      render: (
        element: HTMLElement,
        options: {
          sitekey: string;
          callback: (token: string) => void;
          "expired-callback": () => void;
          "error-callback": () => void;
        },
      ) => string;
      remove: (id: string) => void;
    };
  }
}
export function Turnstile({ onToken }: { onToken: (token: string) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  const t = useT();
  const nonce = useNonce();
  const key = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
  useEffect(() => {
    if (!key || !ready || !ref.current || !window.turnstile) return;
    let active = true;
    const emit = (token: string) => {
      if (active) onToken(token);
    };
    const id = window.turnstile.render(ref.current, {
      sitekey: key,
      callback: emit,
      "expired-callback": () => emit(""),
      "error-callback": () => emit(""),
    });
    return () => {
      active = false;
      window.turnstile?.remove(id);
    };
  }, [key, ready, onToken]);
  if (!key) return null;
  return (
    <>
      <Script
        nonce={nonce}
        src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
        onReady={() => setReady(true)}
      />
      <div ref={ref} aria-label={t("auth.error.captcha")} />
    </>
  );
}
