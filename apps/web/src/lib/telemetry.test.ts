import { afterEach, expect, it, vi } from "vitest";
import {
  NodeClient,
  defaultStackParser,
  type ErrorEvent,
} from "@sentry/nextjs";
import { redactErrorEvent, telemetryOptions } from "./telemetry";

afterEach(() => vi.unstubAllEnvs());

it("keeps useful stack locations while dropping identity and request context", () => {
  const event: ErrorEvent = {
    type: undefined,
    event_id: "event-id",
    user: { email: "private@example.test", ip_address: "192.0.2.1" },
    request: { url: "https://example.test/?otp=654321", data: "private body" },
    extra: {
      photo_url: "https://private.invalid/selfie",
      account_number: "987654321",
    },
    breadcrumbs: [{ message: "provider response contains a secret" }],
    exception: {
      values: [
        {
          type: "Error",
          value: "GHA-123456789-0 +233241234567 otp 654321",
          stacktrace: {
            frames: [
              {
                filename: "/app/src/server/action.ts?token=secret",
                function: "save",
                lineno: 42,
                vars: { password: "private" },
                context_line: "const key = 'secret';",
              },
            ],
          },
        },
      ],
    },
  };
  const safe = redactErrorEvent(event);
  expect(safe.exception?.values?.[0]?.stacktrace?.frames?.[0]).toEqual({
    filename: "action.ts",
    function: "save",
    lineno: 42,
    colno: undefined,
    in_app: undefined,
  });
  const output = JSON.stringify(safe);
  for (const forbidden of [
    "private",
    "secret",
    "654321",
    "GHA-123456789-0",
    "+233241234567",
    "987654321",
    "192.0.2.1",
  ])
    expect(output).not.toContain(forbidden);
  expect(event.request).toBeDefined();
});

it("redacts through the actual SDK before its transport receives an error", async () => {
  const envelopes: unknown[] = [];
  const client = new NodeClient({
    ...telemetryOptions(),
    enabled: true,
    dsn: "https://public@example.invalid/1",
    integrations: [],
    stackParser: defaultStackParser,
    transport: () => ({
      send(envelope) {
        envelopes.push(envelope);
        return Promise.resolve({ statusCode: 200 });
      },
      flush() {
        return Promise.resolve(true);
      },
    }),
  });
  client.captureException(
    new Error("provider secret: GHA-123456789-0 otp 654321"),
  );
  expect(await client.flush(1000)).toBe(true);
  expect(envelopes).toHaveLength(1);
  const payload = JSON.stringify(envelopes);
  expect(payload).toContain("[REDACTED_ERROR]");
  expect(payload).not.toContain("654321");
  expect(payload).not.toContain("GHA-123456789-0");
  await client.close();
});

it("disables outbound reporting without a DSN and disables PII, logs and tracing", () => {
  vi.stubEnv("SENTRY_DSN", "");
  expect(telemetryOptions()).toMatchObject({
    enabled: false,
    sendDefaultPii: false,
    enableLogs: false,
    tracesSampleRate: 0,
    maxBreadcrumbs: 0,
  });
});
