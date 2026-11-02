import { notFound, redirect } from "next/navigation";
import { getSessionUser } from "@/server/auth/session";
import { getOffer } from "@gigwura/server/contracts/index";
import { WorkroomShell } from "@/components/workroom/shell";
import { OfferCard } from "@/components/contracts/offer-card";
export default async function Page({
  params,
}: {
  params: Promise<{ offerId: string }>;
}) {
  const user = await getSessionUser();
  if (!user) redirect("/sign-in");
  const offer = await getOffer(user.id, (await params).offerId).catch(
    () => null,
  );
  if (!offer) notFound();
  return (
    <WorkroomShell>
      <OfferCard offer={offer} userId={user.id} />
    </WorkroomShell>
  );
}
