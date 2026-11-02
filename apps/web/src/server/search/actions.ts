"use server";
import { suggest } from "@gigwura/server/search/index";
import { getT } from "@/lib/i18n";
export async function suggestAction(q: string) {
  if (typeof q !== "string" || q.length > 120) return [];
  const t = await getT();
  return (await suggest(q)).map((x) => ({
    ...x,
    label: x.href.startsWith("/browse/") ? t(x.label) : x.label,
  }));
}
