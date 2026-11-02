import { afterEach, expect, it, vi } from "vitest";
import { createDatabase } from "./client";

afterEach(() => vi.unstubAllEnvs());

it("refuses a hosted Supabase pooler without its trusted CA", () => {
  vi.stubEnv("DATABASE_CA_CERT", "");
  expect(() =>
    createDatabase(
      "postgresql://runtime:unused@aws-0-eu-west-2.pooler.supabase.com:6543/postgres",
    ),
  ).toThrow("DATABASE_CA_CERT is required for Supabase pooler TLS");
});
