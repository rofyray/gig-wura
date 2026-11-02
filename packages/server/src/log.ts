import "server-only";
import { clock } from "./clock";
const forbidden =
  /id_?number|photo|selfie|image|document|account_?number|otp|password|token|secret|authorization|cookie|api_?key/i;
export function redact(value: unknown, seen = new WeakSet<object>()): unknown {
  if (typeof value === "string")
    return value
      .replace(/GHA-\d{9}-\d/gi, "[REDACTED_ID]")
      .replace(/\+?233\d{5}(\d{4})/g, "+233*****$1")
      .replace(/\b0[235]\d{4}(\d{4})\b/g, "0*****$1");
  if (value instanceof Error)
    return { name: value.name, message: "[REDACTED_ERROR]" };
  if (value && typeof value === "object") {
    if (seen.has(value)) return "[CIRCULAR]";
    seen.add(value);
    if (Array.isArray(value)) return value.map((item) => redact(item, seen));
    return Object.fromEntries(
      Object.entries(value)
        .filter(([key]) => !forbidden.test(key))
        .map(([key, item]) => [key, redact(item, seen)]),
    );
  }
  return value;
}
export function createLogger(
  requestId: string,
  write: (line: string) => void = (line) => process.stdout.write(line + "\n"),
) {
  return (event: string, detail: Readonly<Record<string, unknown>> = {}) =>
    write(
      JSON.stringify({
        at: clock.now().toISOString(),
        requestId,
        event,
        detail: redact(detail),
      }),
    );
}
