import "server-only";
import type { Metadata } from "next";
export function publicMetadata(
  title: string,
  description: string,
  path: string,
): Metadata {
  const url = new URL(path, process.env.APP_BASE_URL ?? "http://localhost:3000")
    .href;
  return {
    metadataBase: new URL(process.env.APP_BASE_URL ?? "http://localhost:3000"),
    title: `${title} | GigWura`,
    description,
    alternates: { canonical: url },
    openGraph: { title, description, url, type: "website" },
  };
}
