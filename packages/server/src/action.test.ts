import { it, expect, vi } from "vitest";
import { z } from "zod";
import {
  createAction,
  createServiceAction,
  type ActionDependencies,
} from "./action";
const dependencies = (): ActionDependencies => ({
  getSessionUser: vi.fn(() =>
    Promise.resolve({ id: "user", status: "active" as const }),
  ),
  withTx: vi.fn(),
  consumeRateLimit: vi.fn(() => Promise.resolve(true)),
  reportError: vi.fn(),
});
it("validates before loading a session", async () => {
  const deps = dependencies();
  expect(await createAction(deps)(z.string(), vi.fn())(42)).toMatchObject({
    ok: false,
    errorKey: "errors.validation",
  });
  expect(deps.getSessionUser).not.toHaveBeenCalled();
});
it("rejects unauthenticated and suspended users before transactions", async () => {
  for (const status of [null, "suspended", "deleted"] as const) {
    const deps = dependencies();
    deps.getSessionUser = () =>
      Promise.resolve(status ? { id: "user", status } : null);
    expect(
      await createAction(deps)(z.string(), vi.fn())("input"),
    ).toMatchObject({
      ok: false,
      errorKey: status ? "errors.suspended" : "errors.sessionExpired",
    });
    expect(deps.withTx).not.toHaveBeenCalled();
  }
});
it("rate limits before starting a transaction", async () => {
  const deps = dependencies();
  deps.consumeRateLimit = () => Promise.resolve(false);
  expect(
    await createAction(deps)(z.string(), vi.fn(), {
      rateLimit: { key: "test", capacity: 1, refillPerSecond: 1 },
    })("input"),
  ).toMatchObject({ ok: false, errorKey: "errors.rateLimited" });
  expect(deps.withTx).not.toHaveBeenCalled();
});
it("allows reviewed suspended withdrawals while denying ordinary actions and deleted accounts", async () => {
  const deps = dependencies();
  const handler = vi.fn(() => Promise.resolve("withdrawn"));
  const invoke = createServiceAction(deps)(z.string(), handler, {
    suspendedAccess: "reviewed_withdrawal",
  });
  for (const status of ["suspended", "deleted"] as const) {
    for (const payouts_released of [false, true]) {
      deps.getSessionUser = () =>
        Promise.resolve({
          id: "user",
          status,
          suspension: { payouts_released },
        });
      expect((await invoke("input")).ok).toBe(
        status === "suspended" && payouts_released,
      );
      expect(
        (await createServiceAction(deps)(z.string(), handler)("input")).ok,
      ).toBe(false);
    }
  }
  expect(handler).toHaveBeenCalledOnce();
});
it("hides unknown errors", async () => {
  const deps = dependencies();
  deps.getSessionUser = () =>
    Promise.reject(new Error("private provider details"));
  expect(await createAction(deps)(z.string(), vi.fn())("input")).toMatchObject({
    ok: false,
    errorKey: "errors.generic",
  });
  expect(deps.reportError).toHaveBeenCalledOnce();
});
it("keeps a handled-error request alive until its asynchronous reporter finishes", async () => {
  const deps = dependencies();
  let finishReporting!: () => void;
  const pending = new Promise<void>((resolve) => {
    finishReporting = resolve;
  });
  deps.getSessionUser = () => Promise.reject(new Error("provider failure"));
  deps.reportError = vi.fn(() => pending);
  let returned = false;
  const result = createAction(deps)(
    z.string(),
    vi.fn(),
  )("input").then((value) => {
    returned = true;
    return value;
  });
  await vi.waitFor(() => expect(deps.reportError).toHaveBeenCalledOnce());
  expect(returned).toBe(false);
  finishReporting();
  expect(await result).toEqual({ ok: false, errorKey: "errors.generic" });
});

it("runs parallel service-owned transactions without reserving outer connections", async () => {
  const deps = dependencies();
  const handler = vi.fn((input: string, ctx: { user: { id: string } }) =>
    Promise.resolve(`${ctx.user.id}:${input}`),
  );
  const invoke = createServiceAction(deps)(z.string(), handler);
  const results = await Promise.all(
    Array.from({ length: 8 }, (_, i) => invoke(String(i))),
  );
  expect(results.every((result) => result.ok)).toBe(true);
  expect(handler).toHaveBeenCalledTimes(8);
  expect(deps.withTx).not.toHaveBeenCalled();
});

it("preserves service action validation, suspension, rate limits and error mapping", async () => {
  const deps = dependencies();
  const handler = vi.fn(() =>
    Promise.reject(new Error("private provider payload")),
  );
  const invoke = createServiceAction(deps)(z.string(), handler, {
    rateLimit: { key: "service", capacity: 1, refillPerSecond: 1 },
  });
  expect(await invoke(1)).toMatchObject({
    ok: false,
    errorKey: "errors.validation",
  });
  deps.getSessionUser = () =>
    Promise.resolve({ id: "user", status: "suspended" });
  expect(await invoke("input")).toMatchObject({
    ok: false,
    errorKey: "errors.suspended",
  });
  deps.getSessionUser = () => Promise.resolve({ id: "user", status: "active" });
  deps.consumeRateLimit = () => Promise.resolve(false);
  expect(await invoke("input")).toMatchObject({
    ok: false,
    errorKey: "errors.rateLimited",
  });
  expect(handler).not.toHaveBeenCalled();
  deps.consumeRateLimit = () => Promise.resolve(true);
  expect(await invoke("input")).toMatchObject({
    ok: false,
    errorKey: "errors.generic",
  });
  expect(deps.reportError).toHaveBeenCalledOnce();
  expect(deps.withTx).not.toHaveBeenCalled();
});
