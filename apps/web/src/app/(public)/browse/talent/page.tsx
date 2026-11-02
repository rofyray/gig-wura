import { PublicFrame } from "@/components/landing/PublicFrame";
import { Results, type SearchParams } from "@/components/search/Results";
import { getT } from "@/lib/i18n";
import { publicMetadata } from "@/server/search/queries";
export async function generateMetadata() {
  const t = await getT();
  return publicMetadata(
    t("discover.browse.freelancers"),
    t("landing.hero.subtitle"),
    "/browse/talent",
  );
}
export default async function TalentPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  return (
    <PublicFrame>
      <Results params={{ ...(await searchParams), type: "freelancers" }} />
    </PublicFrame>
  );
}
