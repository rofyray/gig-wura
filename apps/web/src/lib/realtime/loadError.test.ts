import { expect, it } from "vitest";
import { RealtimeLoadError } from "./loadError";

it.each([0, 408, 425, 429, 500, 502, 503, 504])(
  "allows bounded retries for transient HTTP status %s",
  (status) => {
    expect(new RealtimeLoadError(status).retryable).toBe(true);
  },
);
it.each(["08006", "40001", "40P01", "53300", "57014", "57P03"])(
  "allows bounded retries for transient database code %s",
  (code) => {
    expect(new RealtimeLoadError(400, code).retryable).toBe(true);
  },
);
it.each([
  [401, "08006"],
  [403, "40001"],
  [500, "42501"],
  [500, "PGRST300"],
  [400, "PGRST301"],
  [400, "22P02"],
  [404, "42P01"],
] as const)("does not retry permanent failure %s/%s", (status, code) => {
  expect(new RealtimeLoadError(status, code).retryable).toBe(false);
});
it("keeps only HTTP status and constrained codes for diagnostics", () => {
  const error = new RealtimeLoadError(503, "private.example?token=secret");
  expect(error.status).toBe(503);
  expect(error.code).toBe("UNKNOWN");
  expect(error.message).toBe("Realtime snapshot unavailable");
  expect(JSON.stringify(error)).not.toContain("secret");
});
