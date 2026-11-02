import { it, expect, vi } from "vitest";
import { z } from "zod";
import { createAction, type ActionDependencies } from "./action";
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
