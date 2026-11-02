import { afterEach, beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({
  exchange: vi.fn(),
  sync: vi.fn(),
  redirect: vi.fn(),
  hasCookie: vi.fn(),
}));
vi.mock("next/headers", () => ({
  cookies: () => Promise.resolve({ has: mocks.hasCookie }),
}));
vi.mock("../../../lib/supabase/server", () => ({
  createClient: () =>
    Promise.resolve({
      auth: { exchangeCodeForSession: mocks.exchange },
    }),
}));
vi.mock("../../../server/auth/session", () => ({
  syncVerifiedContact: mocks.sync,
}));
vi.mock("@gigwura/server/users/index", () => ({
  getPostAuthRedirect: mocks.redirect,
}));
import { GET } from "./route";

beforeEach(() => {
  vi.stubEnv("APP_BASE_URL", "https://gigwura.test");
  mocks.exchange.mockResolvedValue({
    data: { user: { id: "owner" } },
    error: null,
  });
  mocks.sync.mockResolvedValue(undefined);
  mocks.redirect.mockResolvedValue("/onboarding");
  mocks.hasCookie.mockReturnValue(false);
});
afterEach(() => {
  vi.clearAllMocks();
  vi.unstubAllEnvs();
});

it("routes successful OAuth through persisted continuation without trusting query redirects", async () => {
  mocks.hasCookie.mockReturnValue(true);
  const response = await GET(
    new Request(
      "https://gigwura.test/auth/callback?code=once&next=https://evil.test",
    ),
  );
  expect(response.status).toBe(303);
  expect(response.headers.get("location")).toBe(
    "https://gigwura.test/onboarding/continue",
  );
  expect(mocks.sync).toHaveBeenCalledOnce();
  expect(mocks.hasCookie).toHaveBeenCalledWith("gw-auth-next");
  expect(mocks.redirect).not.toHaveBeenCalled();
  expect(response.headers.get("cache-control")).toBe("private, no-store");
  expect(response.headers.get("referrer-policy")).toBe("no-referrer");
});
it("keeps password recovery ahead of a pending checkout continuation", async () => {
  mocks.hasCookie.mockReturnValue(true);
  const response = await GET(
    new Request("https://gigwura.test/auth/callback?code=once&next=reset"),
  );
  expect(response.headers.get("location")).toBe(
    "https://gigwura.test/reset-password/confirm",
  );
});
it("uses persisted onboarding status when no continuation is present", async () => {
  const response = await GET(
    new Request(
      "https://gigwura.test/auth/callback?code=once&next=//evil.test",
    ),
  );
  expect(response.headers.get("location")).toBe(
    "https://gigwura.test/onboarding",
  );
  expect(mocks.redirect).toHaveBeenCalledWith("owner");
});
it("does not follow a continuation when the code exchange fails", async () => {
  mocks.hasCookie.mockReturnValue(true);
  mocks.exchange.mockResolvedValue({
    data: { user: null },
    error: new Error("expired"),
  });
  const response = await GET(
    new Request("https://gigwura.test/auth/callback?code=expired"),
  );
  expect(response.headers.get("location")).toBe(
    "https://gigwura.test/sign-in?error=callback",
  );
  expect(mocks.sync).not.toHaveBeenCalled();
});
