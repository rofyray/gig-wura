import { ActionsServer } from "@/components/auth/ActionsServer";
import { redirect } from "next/navigation";
import { loadOnboarding } from "@/components/onboarding/load";
import { FreelancerWizard } from "@/components/onboarding/FreelancerWizard";
import { Availability } from "@/components/profile/Availability";
import "@/components/onboarding/flow.css";
export default async function Page() {
  const data = await loadOnboarding();
  if (!data.freelancer) redirect("/onboarding/client");
  return (
    <ActionsServer>
      <FreelancerWizard data={data} editing />
      <Availability initial={data.freelancer.availability} />
    </ActionsServer>
  );
}
