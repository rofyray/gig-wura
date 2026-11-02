export const revalidate = 600;
import type { MetadataRoute } from "next";
import { sitemapPages, sitemapEntries } from "@gigwura/server/search/seo";
export async function generateSitemaps() {
  return Array.from({ length: await sitemapPages() }, (_, id) => ({ id }));
}
export default async function sitemap({
  id,
}: {
  id: Promise<string>;
}): Promise<MetadataRoute.Sitemap> {
  const page = Number(await id);
  const origin = process.env.APP_BASE_URL ?? "http://localhost:3000";
  return (await sitemapEntries(page)).map((r) => ({
    url: new URL(r.path, origin).href,
    lastModified: r.updated,
  }));
}
