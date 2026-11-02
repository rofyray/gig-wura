"use client";
import { useState, useTransition, useCallback } from "react";
export type Result<T> =
  | { ok: true; data: T }
  | { ok: false; errorKey: string; params?: Record<string, unknown> };
export function useAction() {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const run = useCallback(function run<T>(
    operation: () => Promise<Result<T>>,
    success?: (data: T) => void,
  ) {
    setError("");
    startTransition(async () => {
      try {
        const result = await operation();
        if (result.ok) success?.(result.data);
        else setError(result.errorKey);
      } catch {
        setError("errors.generic");
      }
    });
  }, []);
  return { pending, error, setError, run };
}
