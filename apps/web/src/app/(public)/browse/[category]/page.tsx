import { CategoryPage, categoryData } from "@/components/search/CategoryPage";
import { getT } from "@/lib/i18n";
import { publicMetadata } from "@/server/search/queries";
export async function generateMetadata({
  params,
}: {
  params: Promise<{ category: string }>;
}) {
  const { category } = await params,
    { c } = await categoryData(category),
    t = await getT();
  return publicMetadata(
    t(c.nameKey),
    t(c.descriptionKey),
    `/browse/${category}`,
  );
}
export default async function Page({
  params,
}: {
  params: Promise<{ category: string }>;
}) {
  return <CategoryPage {...await params} />;
}
