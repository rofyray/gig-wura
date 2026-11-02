import { PublicFrame } from "@/components/landing/PublicFrame";
import { Results, type SearchParams } from "@/components/search/Results";
import { getT } from "@/lib/i18n";
import { publicMetadata } from "@/server/search/queries";
export async function generateMetadata() {
  const t = await getT();
  return {
    ...publicMetadata(
      t("discover.browse.title"),
      t("landing.hero.subtitle"),
      "/search",
    ),
    robots: { index: false, follow: true },
  };
}
export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  return (
    <PublicFrame>
      <Results params={await searchParams} />
    </PublicFrame>
  );
}
