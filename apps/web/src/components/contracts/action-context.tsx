"use client";
import { createContext, useContext, type ReactNode } from "react";
import type * as Contracts from "@/server/contracts/actions";
import type * as Uploads from "@/server/messaging/uploads";
import type * as Messaging from "@/server/messaging/actions";
import type * as Funding from "@/server/payments/funding";
export type ContractActions = typeof Contracts &
  typeof Uploads &
  Pick<typeof Messaging, "sendMessageAction" | "markConversationRead"> &
  typeof Funding;
const Context = createContext<ContractActions | null>(null);
export function ContractActionProvider({
  actions,
  children,
}: {
  actions: ContractActions;
  children: ReactNode;
}) {
  return <Context value={actions}>{children}</Context>;
}
export function useContractActions() {
  const value = useContext(Context);
  if (!value) throw new Error("Contract action provider required");
  return value;
}
