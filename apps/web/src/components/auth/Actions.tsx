"use client";
import { createContext, useContext, type ReactNode } from "react";
import type * as Auth from "@/server/auth/actions";
import type * as Users from "@/server/users/actions";
import type * as Kyc from "@/server/kyc/actions";
import type * as Onboarding from "@/server/users/onboarding";
export interface Actions {
  auth: typeof Auth;
  users: typeof Users;
  kyc: Pick<
    typeof Kyc,
    | "startVerification"
    | "markSubmitted"
    | "abandonVerification"
    | "getMyVerificationStatus"
    | "submitCredential"
  >;
  onboarding: typeof Onboarding;
}
const ActionContext = createContext<Actions | null>(null);
export function ActionsProvider({
  actions,
  children,
}: {
  actions: Actions;
  children: ReactNode;
}) {
  return <ActionContext value={actions}>{children}</ActionContext>;
}
export function useActions() {
  const value = useContext(ActionContext);
  if (!value) throw new Error("Server action provider required");
  return value;
}
