import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";
import { DomainError } from "@gigwura/shared/errors";
export interface AuthContext {
  userId: string;
  sessionId: string;
  amr: readonly { method: string; timestamp: number }[];
  stepUpToken?: string;
  emailVerified: boolean;
  phoneVerified: boolean;
  appMetadata: {
    role?: string | undefined;
    admin_scopes?: string[] | undefined;
  };
}
const context = new AsyncLocalStorage<AuthContext>();
/** Populate only after Auth verifies the user and JWT; never from action input. */
export function withAuthContext<T>(value: AuthContext, run: () => T): T {
  return context.run(value, run);
}
export function currentAuthContext(userId: string): AuthContext {
  const value = context.getStore();
  if (!value || value.userId !== userId)
    throw new DomainError("UNAUTHENTICATED");
  return value;
}
