import { redirect } from "next/navigation";
import { loadOnboarding } from "@/components/onboarding/load";
import { FreelancerWizard } from "@/components/onboarding/FreelancerWizard";
export default async function Page() {
  const data = await loadOnboarding();
  if (!data.freelancer) redirect("/onboarding/start");
  return <FreelancerWizard data={data} />;
}
