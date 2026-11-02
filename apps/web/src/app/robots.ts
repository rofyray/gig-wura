export const revalidate = 600;
import type { MetadataRoute } from "next";
import { sitemapPages } from "@gigwura/server/search/seo";
export default async function robots(): Promise<MetadataRoute.Robots> {
  const origin = process.env.APP_BASE_URL ?? "http://localhost:3000";
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/admin",
        "/api",
        "/onboarding",
        "/profile/edit",
        "/services",
        "/jobs",
        "/proposals",
        "/orders",
        "/workroom",
        "/messages",
        "/notifications",
        "/wallet",
        "/receipts",
        "/settings",
        "/pay",
        "/concierge/",
        "/search",
      ],
    },
    sitemap: Array.from(
      { length: await sitemapPages() },
      (_, id) => `${origin}/sitemap/${id}.xml`,
    ),
  };
}
