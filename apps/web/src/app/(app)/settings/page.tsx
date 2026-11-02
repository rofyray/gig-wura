import { ActionsServer } from "@/components/auth/ActionsServer";
import { headers } from "next/headers";
import { z } from "zod";
import { NonceProvider } from "@/components/auth/Nonce";
import { loadOnboarding } from "@/components/onboarding/load";
import { Settings } from "@/components/profile/Settings";
import "@/components/onboarding/flow.css";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ requestId?: string }>;
}) {
  const query = await searchParams;
  const requestId = z.uuid().safeParse(query.requestId);
  return (
    <ActionsServer>
      <NonceProvider nonce={(await headers()).get("x-nonce") ?? ""}>
        <Settings
          data={await loadOnboarding()}
          exportRequestId={requestId.success ? requestId.data : null}
        />
      </NonceProvider>
    </ActionsServer>
  );
}
