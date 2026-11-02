import "server-only";
import { z } from "zod";
import { DomainError, errorCopyKey } from "@gigwura/shared/errors";
import type { Transaction } from "@gigwura/db";
import { canReceivePayouts } from "./payouts/eligibility";
export interface SessionUser {
  id: string;
  status: "active" | "suspended" | "deleted";
  suspension?: unknown;
}
export interface ActionDependencies {
  getSessionUser: () => Promise<SessionUser | null>;
  withTx: <T>(handler: (tx: Transaction) => Promise<T>) => Promise<T>;
  consumeRateLimit: (
    userId: string,
    rule: { key: string; capacity: number; refillPerSecond: number },
  ) => Promise<boolean>;
  reportError: (error: unknown) => void | Promise<void>;
}
export interface ActionOptions {
  rateLimit?: { key: string; capacity: number; refillPerSecond: number };
  /** Only the withdrawal action may opt in; its domain repeats this check under lock. */
  suspendedAccess?: "reviewed_withdrawal";
}

function bindAction<S extends z.ZodType, R>(
  deps: ActionDependencies,
  schema: S,
  run: (input: z.output<S>, user: SessionUser) => Promise<R>,
  opts: ActionOptions,
) {
  return async (input: unknown) => {
    const parsed = schema.safeParse(input);
    if (!parsed.success)
      return {
        ok: false as const,
        errorKey: "errors.validation",
        fieldErrors: Object.fromEntries(
          parsed.error.issues.map((issue) => [
            issue.path.join("."),
            "errors.validation",
          ]),
        ),
      };
    try {
      const user = await deps.getSessionUser();
      if (!user) throw new DomainError("UNAUTHENTICATED");
      if (
        user.status !== "active" &&
        !(
          opts.suspendedAccess === "reviewed_withdrawal" &&
          canReceivePayouts({ ...user, suspension: user.suspension })
        )
      )
        throw new DomainError("SUSPENDED");
      if (
        opts.rateLimit &&
        !(await deps.consumeRateLimit(user.id, opts.rateLimit))
      )
        throw new DomainError("RATE_LIMITED");
      return { ok: true as const, data: await run(parsed.data, user) };
    } catch (error) {
      if (error instanceof DomainError)
        return {
          ok: false as const,
          errorKey: errorCopyKey(error.code),
          params: error.params,
        };
      await deps.reportError(error);
      return { ok: false as const, errorKey: "errors.generic" };
    }
  };
}

export function createAction(deps: ActionDependencies) {
  return function action<S extends z.ZodType, R>(
    schema: S,
    handler: (
      input: z.output<S>,
      ctx: { user: SessionUser; tx: Transaction },
    ) => Promise<R>,
    opts: ActionOptions = {},
  ) {
    return bindAction(
      deps,
      schema,
      (input, user) => deps.withTx((tx) => handler(input, { user, tx })),
      opts,
    );
  };
}

/** For services that own their atomic transactions or perform provider I/O.
 * Never reserve an outer connection while such a service waits for its own. */
export function createServiceAction(deps: ActionDependencies) {
  return function serviceAction<S extends z.ZodType, R>(
    schema: S,
    handler: (input: z.output<S>, ctx: { user: SessionUser }) => Promise<R>,
    opts: ActionOptions = {},
  ) {
    return bindAction(
      deps,
      schema,
      (input, user) => handler(input, { user }),
      opts,
    );
  };
}
