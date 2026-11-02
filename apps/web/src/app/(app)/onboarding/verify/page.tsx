import { redirect } from "next/navigation";
import { loadOnboarding } from "@/components/onboarding/load";
import { Verification } from "@/components/kyc/Verification";
export default async function Page() {
  const data = await loadOnboarding();
  if (!data.freelancer) redirect("/onboarding/start");
  return (
    <Verification
      userId={data.user.id}
      name={data.user.displayName}
      partnerId={process.env.SMILEID_PARTNER_ID ?? ""}
      environment={
        process.env.SMILEID_ENV === "production" ? "live" : "sandbox"
      }
    />
  );
}
