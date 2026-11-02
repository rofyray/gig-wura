import type { Instrumentation } from "next";

export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const [{ init }, { telemetryOptions }] = await Promise.all([
      import("@sentry/nextjs"),
      import("./lib/telemetry"),
    ]);
    init(telemetryOptions());
    const { configurePayments } = await import("./server/payments/configure");
    configurePayments();
    const { configureConcierge } = await import("./server/concierge/configure");
    configureConcierge();
    await import("./server/notify/configure");
  }
}

export const onRequestError: Instrumentation.onRequestError = async (
  ...args
) => {
  if (process.env.NEXT_RUNTIME === "nodejs" && process.env.SENTRY_DSN) {
    const { captureRequestError } = await import("@sentry/nextjs");
    captureRequestError(...args);
  }
};
