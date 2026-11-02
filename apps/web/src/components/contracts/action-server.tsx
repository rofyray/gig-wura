import "server-only";
import type { ReactNode } from "react";
import * as contracts from "@/server/contracts/actions";
import * as uploads from "@/server/messaging/uploads";
import * as funding from "@/server/payments/funding";
import {
  sendMessageAction,
  markConversationRead,
} from "@/server/messaging/actions";
import { ContractActionProvider } from "./action-context";
export function ContractActionsServer({ children }: { children: ReactNode }) {
  return (
    <ContractActionProvider
      actions={{
        ...contracts,
        ...uploads,
        ...funding,
        sendMessageAction,
        markConversationRead,
      }}
    >
      {children}
    </ContractActionProvider>
  );
}
