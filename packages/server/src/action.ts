import "server-only";
import { z } from "zod";
import { DomainError, errorCopyKey } from "@gigwura/shared/errors";
import type { Transaction } from "@gigwura/db";
export interface SessionUser {
  id: string;
  status: "active" | "suspended" | "deleted";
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
export function createAction(deps: ActionDependencies) {
  return function action<S extends z.ZodType, R>(
    schema: S,
    handler: (
      input: z.output<S>,
      ctx: { user: SessionUser; tx: Transaction },
    ) => Promise<R>,
    opts: {
      rateLimit?: { key: string; capacity: number; refillPerSecond: number };
    } = {},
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
        if (user.status !== "active") throw new DomainError("SUSPENDED");
        if (
          opts.rateLimit &&
          !(await deps.consumeRateLimit(user.id, opts.rateLimit))
        )
          throw new DomainError("RATE_LIMITED");
        const data = await deps.withTx((tx) =>
          handler(parsed.data, { user, tx }),
        );
        return { ok: true as const, data };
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
  };
}
