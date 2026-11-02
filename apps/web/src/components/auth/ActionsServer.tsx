import "server-only";
import type { ReactNode } from "react";
import * as auth from "@/server/auth/actions";
import * as users from "@/server/users/actions";
import * as onboarding from "@/server/users/onboarding";
import {
  startVerification,
  markSubmitted,
  abandonVerification,
  getMyVerificationStatus,
  submitCredential,
} from "@/server/kyc/actions";
import { ActionsProvider } from "./Actions";
export function ActionsServer({ children }: { children: ReactNode }) {
  return (
    <ActionsProvider
      actions={{
        auth: { ...auth },
        users: { ...users },
        onboarding: { ...onboarding },
        kyc: {
          startVerification,
          markSubmitted,
          abandonVerification,
          getMyVerificationStatus,
          submitCredential,
        },
      }}
    >
      {children}
    </ActionsProvider>
  );
}
