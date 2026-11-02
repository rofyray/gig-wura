import "server-only";
import type { ErrorEvent, NodeOptions } from "@sentry/nextjs";
import { redact } from "@gigwura/server/log";

// Keep diagnostic stack locations, never request bodies, provider messages or identity data.
export function redactErrorEvent(event: ErrorEvent): ErrorEvent {
  return {
    type: undefined,
    ...(event.event_id && { event_id: event.event_id }),
    ...(event.timestamp !== undefined && { timestamp: event.timestamp }),
    level: "error",
    platform: "node",
    ...(event.environment && { environment: event.environment }),
    ...(event.release && { release: event.release }),
    ...(event.message && { message: "[REDACTED_ERROR]" }),
    exception: {
      values: (event.exception?.values ?? []).map((exception) => ({
        type: ["Error", "TypeError", "RangeError", "SyntaxError"].includes(
          exception.type ?? "",
        )
          ? (exception.type ?? "Error")
          : "Error",
        value: "[REDACTED_ERROR]",
        stacktrace: {
          frames: (exception.stacktrace?.frames ?? []).map((frame) => ({
            filename:
              typeof frame.filename === "string"
                ? String(
                    redact(
                      frame.filename.split(/[?#]/)[0]?.split(/[\\/]/).at(-1),
                    ),
                  )
                : "unknown",
            function:
              typeof frame.function === "string"
                ? String(redact(frame.function))
                : "unknown",
            ...(frame.lineno !== undefined && { lineno: frame.lineno }),
            ...(frame.colno !== undefined && { colno: frame.colno }),
            ...(frame.in_app !== undefined && { in_app: frame.in_app }),
          })),
        },
      })),
    },
  };
}

export function telemetryOptions(): NodeOptions {
  return {
    dsn: process.env.SENTRY_DSN,
    enabled: Boolean(process.env.SENTRY_DSN),
    environment: process.env.VERCEL_ENV ?? process.env.NODE_ENV,
    sendDefaultPii: false,
    tracesSampleRate: 0,
    enableLogs: false,
    maxBreadcrumbs: 0,
    beforeSend: redactErrorEvent,
  };
}
