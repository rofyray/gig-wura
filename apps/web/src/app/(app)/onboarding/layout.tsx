import { ActionsServer } from "@/components/auth/ActionsServer";
import { headers } from "next/headers";
import { NonceProvider } from "@/components/auth/Nonce";
import type { ReactNode } from "react";
import { loadOnboarding } from "@/components/onboarding/load";
import "@/components/onboarding/flow.css";
export default async function Layout({ children }: { children: ReactNode }) {
  await loadOnboarding();
  return (
    <ActionsServer>
      <NonceProvider nonce={(await headers()).get("x-nonce") ?? ""}>
        {children}
      </NonceProvider>
    </ActionsServer>
  );
}
