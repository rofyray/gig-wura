import { redirect } from "next/navigation";
import { loadOnboarding } from "@/components/onboarding/load";
export default async function Page() {
  const { user, freelancer } = await loadOnboarding();
  if (!user.isClient && !user.isFreelancer) redirect("/onboarding/start");
  if (user.activeMode === "freelancer")
    redirect(
      freelancer?.applicationStatus === "draft" ||
        freelancer?.applicationStatus === "changes_requested"
        ? "/onboarding/freelancer"
        : "/onboarding/status",
    );
  redirect("/onboarding/client");
}
