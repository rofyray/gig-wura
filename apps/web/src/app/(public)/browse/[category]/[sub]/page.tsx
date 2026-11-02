import { CategoryPage, categoryData } from "@/components/search/CategoryPage";
import { getT } from "@/lib/i18n";
import { publicMetadata } from "@/server/search/queries";
export async function generateMetadata({
  params,
}: {
  params: Promise<{ category: string; sub: string }>;
}) {
  const { category, sub } = await params,
    { c, s } = await categoryData(category, sub),
    t = await getT();
  return publicMetadata(
    t(s!.nameKey),
    t(c.descriptionKey),
    `/browse/${category}/${sub}`,
  );
}
export default async function Page({
  params,
}: {
  params: Promise<{ category: string; sub: string }>;
}) {
  return <CategoryPage {...await params} />;
}
