import "server-only";
import { sql } from "drizzle-orm";
import { getDatabase } from "@gigwura/db";
import type { SearchConnection } from "./index";
const catalogue = sql`select '/s/'||s.slug path,s.updated_at updated from services s join freelancer_profiles fp on fp.user_id=s.freelancer_id join users u on u.id=fp.user_id where s.status='published' and fp.published and fp.application_status='approved' and u.status='active'
 union all select '/f/'||fp.handle,fp.updated_at from freelancer_profiles fp join users u on u.id=fp.user_id where fp.published and fp.application_status='approved' and u.status='active'
 union all select '/j/'||j.id,j.updated_at from jobs j join users u on u.id=j.client_id where j.status='open' and j.visibility='public' and u.status='active'
 union all select '/browse/'||c.slug,c.created_at from categories c
 union all select '/browse/'||c.slug||'/'||s.slug,s.created_at from subcategories s join categories c on c.id=s.category_id where not s.archived`;
export async function sitemapPages(db: SearchConnection = getDatabase()) {
  const rows = await db.execute<{ total: number }>(
    sql`select count(*)::int total from (${catalogue}) catalogue`,
  );
  return Math.max(1, Math.ceil((Number(rows[0]!.total) + 4) / 5000));
}
export async function sitemapEntries(
  page: number,
  db: SearchConnection = getDatabase(),
) {
  if (!Number.isSafeInteger(page) || page < 0) return [];
  const rows = await db.execute<{ path: string; updated: Date }>(
    sql`select * from (${catalogue} union all select '/',now() union all select '/concierge',now() union all select '/browse/talent',now() union all select '/how-ranking-works',now()) catalogue order by path limit 5000 offset ${page * 5000}`,
  );
  return Array.from(rows);
}
