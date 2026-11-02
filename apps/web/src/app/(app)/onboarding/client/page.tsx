import { redirect } from "next/navigation";
import { loadOnboarding } from "@/components/onboarding/load";
import { ClientWizard } from "@/components/onboarding/ClientWizard";
export default async function Page() {
  const data = await loadOnboarding();
  if (!data.user.isClient) redirect("/onboarding/start");
  return <ClientWizard data={data} />;
}
