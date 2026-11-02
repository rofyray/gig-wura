import { ActionsServer } from "@/components/auth/ActionsServer";
import { headers } from "next/headers";
import { NonceProvider } from "@/components/auth/Nonce";
import type { ReactNode } from "react";
import Link from "next/link";
import { Brand } from "@/components/AppShell";
import "@/components/onboarding/flow.css";
export default async function AuthLayout({
  children,
}: {
  children: ReactNode;
}) {
  const nonce = (await headers()).get("x-nonce") ?? "";
  return (
    <ActionsServer>
      <NonceProvider nonce={nonce}>
        <main className="gw-flow gw-auth-flow">
          <Link href="/">
            <Brand />
          </Link>
          {children}
        </main>
      </NonceProvider>
    </ActionsServer>
  );
}
