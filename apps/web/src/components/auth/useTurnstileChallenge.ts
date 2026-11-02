"use client";
import { useCallback, useRef, useState } from "react";
/** A Turnstile token is single-use, including attempts that fail after verification. */
export function useTurnstileChallenge() {
  const current = useRef("");
  const [token, setToken] = useState("");
  const [generation, setGeneration] = useState(0);
  const onToken = useCallback((value: string) => {
    current.current = value;
    setToken(value);
  }, []);
  const consume = useCallback(() => {
    const value = current.current;
    current.current = "";
    setToken("");
    setGeneration((previous) => previous + 1);
    return value || undefined;
  }, []);
  return {
    onToken,
    consume,
    generation,
    waiting: Boolean(process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY) && !token,
  };
}
