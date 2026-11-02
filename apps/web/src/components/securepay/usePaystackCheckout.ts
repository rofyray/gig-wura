"use client";
import { useEffect, useMemo, useState, useRef } from "react";
import { flushSync } from "react-dom";
import { createClient } from "@/lib/supabase/browser";

import {
  CheckoutController,
  type CheckoutState,
  type FundingStatus,
} from "./checkout-controller";
export type CheckoutActions = {
  fundMilestoneAction: (input: {
    milestoneId: string;
  }) => Promise<
    | { ok: true; data: { accessCode: string; reference: string } }
    | { ok: false; errorKey: string }
  >;
  cancelFundingAction: (input: {
    reference: string;
  }) => Promise<{ ok: true; data: unknown } | { ok: false; errorKey: string }>;
};
export function usePaystackCheckout({
  fundMilestoneAction,
  cancelFundingAction,
}: CheckoutActions) {
  const popupRef = useRef<InstanceType<
    typeof import("@paystack/inline-js").default
  > | null>(null);
  const [state, setState] = useState<CheckoutState>("idle");
  const controller = useMemo(
    () =>
      new CheckoutController({
        changed(state) {
          // Release an enclosing React Aria focus scope before the provider creates its iframe.
          if (state === "in_popup") flushSync(() => setState(state));
          else setState(state);
        },
        async initialize(milestoneId) {
          const result = await fundMilestoneAction({ milestoneId });
          if (!result.ok) throw new Error(result.errorKey);
          return result.data;
        },
        async cancel(reference) {
          const result = await cancelFundingAction({ reference });
          if (!result.ok) throw new Error(result.errorKey);
        },
        async status(reference) {
          const response = await fetch(
            `/api/securepay/status/${encodeURIComponent(reference)}`,
            { cache: "no-store" },
          );
          if (!response.ok) throw new Error("Status unavailable");
          return (await response.json()) as FundingStatus | null;
        },
        subscribe(milestoneId, onChange) {
          const client = createClient();
          const channel = client
            .channel(`payment:${milestoneId}`)
            .on(
              "postgres_changes",
              {
                event: "UPDATE",
                schema: "public",
                table: "milestones",
                filter: `id=eq.${milestoneId}`,
              },
              onChange,
            )
            .subscribe();
          return () => {
            void client.removeChannel(channel);
          };
        },
        async popup(accessCode, callbacks) {
          const { default: Paystack } = await import("@paystack/inline-js");
          popupRef.current ??= new Paystack();
          popupRef.current.resumeTransaction(accessCode, callbacks);
        },
      }),
    [fundMilestoneAction, cancelFundingAction],
  );
  useEffect(() => () => controller.dispose(), [controller]);
  return {
    state,
    start: (milestoneId: string) => controller.start(milestoneId),
  };
}
