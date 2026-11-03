import "server-only";
import { sql, eq, and } from "drizzle-orm";
import {
  getDatabase,
  freelancerProfiles,
  users,
  type Database,
  type Transaction,
} from "@gigwura/db";
import { language_code } from "@gigwura/shared/enums";
import { DomainError } from "@gigwura/shared/errors";
import { currentAuthContext } from "../auth/context";
import { readBadges } from "../kyc/access";
import { rankingScore } from "./ranking";
import {
  searchInputSchema,
  type SearchInput,
  type SearchFilters,
} from "./input";
export type SearchConnection = Database | Transaction;
export type SearchPage<T> = { items: T[]; page: number; hasMore: boolean };
export interface FreelancerResult {
  id: string;
  handle: string;
  name: string;
  avatar: string | null;
  headline: string | null;
  region: string | null;
  languages: { code: string; level?: string }[];
  badges: { type: string }[];
  rating: number;
  ratingCount: number;
  price: number | null;
  availability: string;
  newcomer: boolean;
  verified: boolean;
}
export interface ServiceResult {
  id: string;
  slug: string;
  title: string;
  price: number;
  cover: {
    path?: string;
    thumb_path?: string;
    thumbPath?: string;
    kind?: string;
  } | null;
  billing: "one_off" | "monthly";
  category: string;
  freelancer: FreelancerResult;
  newcomer: boolean;
}
function profileFilters(v: SearchFilters) {
  return sql`fp.published and u.status='active' and fp.application_status='approved'
 and coalesce(fp.availability->>'status','available') <> 'away'
 and (${v.verified ?? false} = false or fp.kyc_status='verified')
 and (${v.available ?? false} = false or fp.availability->>'status'='available')
 and (${v.badge ?? null}::text is null or exists(select 1 from jsonb_array_elements(fp.badges) b where b->>'type'=${v.badge ?? null} and (b->>'expires_at' is null or (b->>'expires_at')::timestamptz > now())))
 and (${v.language ?? null}::text is null or fp.languages @> jsonb_build_array(jsonb_build_object('code',${v.language ?? null}::text)))
 and (${v.region ?? null}::text is null or fp.region::text=${v.region ?? null})
 and (${v.minRating ?? null}::numeric is null or coalesce((fp.stats->>'rating_avg')::numeric,0)>=${v.minRating ?? null})`;
}
const freelancerJson = sql`jsonb_build_object('id',fp.user_id,'handle',fp.handle,'name',u.display_name,'avatar',u.avatar_path,
 'headline',fp.headline,'region',fp.region,'languages',coalesce((select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('code',l->>'code','level',case when jsonb_typeof(l->'level')='string' then left(l->>'level',120) end))) from jsonb_array_elements(case when jsonb_typeof(fp.languages)='array' then fp.languages else '[]'::jsonb end) l where jsonb_typeof(l)='object' and jsonb_typeof(l->'code')='string' and l->>'code' in (${sql.join(
   language_code.map((code) => sql`${code}`),
   sql`, `,
 )})),'[]'::jsonb),
 'badges',coalesce((select jsonb_agg(jsonb_build_object('type',b->>'type')) from jsonb_array_elements(fp.badges) b where b->>'expires_at' is null or (b->>'expires_at')::timestamptz>now()),'[]'::jsonb),
 'rating',coalesce((fp.stats->>'rating_avg')::numeric,0),'ratingCount',coalesce((fp.stats->>'rating_count')::int,0),
 'price',fp.project_from_pesewas,'availability',fp.availability->>'status','verified',fp.kyc_status='verified')`;
function ordering(v: SearchFilters) {
  return sql`case when ${v.sort}='relevance' then score end desc nulls last,
 case when ${v.sort}='rating' then rating end desc nulls last,
 case when ${v.sort}='price_low' then price end asc nulls last,
 case when ${v.sort}='response_time' then response end asc nulls last,
 case when ${v.sort}='newest' then published end desc nulls last,id`;
}
/** Rank all matching IDs before slicing; build public JSON only for the selected page. */
function exposure(v: SearchFilters) {
  return sql`, ordered as materialized (select *,row_number() over(order by ${ordering(v)}) as rank from matched),
 fresh as (select id,row_number() over(order by hashtext(owner_id::text||current_date::text),id) n from ordered where eligible and ${v.sort}='relevance'),
 reserved as materialized (select id,((n-1)/2)*25+case when n%2=1 then 4 else 9 end pos from fresh where ((n-1)/2)*25+case when n%2=1 then 4 else 9 end <= (select count(*) from ordered)),
 remaining as (select id,row_number() over(order by rank) n from ordered where id not in(select id from reserved)),
 positions as (select id,pos,true newcomer from reserved union all
 select id,least(n+(select count(*) from reserved),((n-1)/23)*25+((n-1)%23)+1+case when ((n-1)%23)+1>=4 then 1 else 0 end+case when ((n-1)%23)+1>=8 then 1 else 0 end),false from remaining),
 page as materialized (select id,pos,newcomer from positions order by pos limit 26 offset ${(v.page - 1) * 25})`;
}
function resultPage<T>(rows: { data: T }[], page: number): SearchPage<T> {
  return {
    items: rows.slice(0, 25).map((r) => r.data),
    hasMore: rows.length > 25,
    page,
  };
}
export async function searchServices(
  raw: SearchInput = {},
  db: SearchConnection = getDatabase(),
): Promise<SearchPage<ServiceResult>> {
  const v = searchInputSchema.parse(raw);
  const rows = await db.execute<{
    data: ServiceResult;
  }>(sql`with q as(select websearch_to_tsquery('simple',${v.q}) tsq), matched as (
 select s.id,fp.user_id owner_id,s.min_price_pesewas price,s.published_at published,
 coalesce((s.stats->>'rating_avg')::numeric,0) rating,(fp.stats->>'response_time_mins')::numeric response,
 case when ${v.q}='' then fp.ranking_score else .6*ts_rank_cd(s.search,q.tsq)+.4*fp.ranking_score end score,
 fp.kyc_status='verified' and coalesce((fp.stats->>'completed_contracts')::int,0)<3 eligible
 from services s join freelancer_profiles fp on fp.user_id=s.freelancer_id join users u on u.id=fp.user_id cross join q
 where s.status='published' and ${profileFilters(v)}
 and (${v.q}='' or s.search@@q.tsq or s.title % ${v.q} or ${v.q} <% s.title)
 and (${v.category ?? null}::text is null or s.category_id=${v.category ?? null})
 and (${v.sub ?? null}::text is null or s.subcategory_id=${v.sub ?? null})
 and (${v.minPrice ?? null}::bigint is null or s.min_price_pesewas>=${v.minPrice ?? null})
 and (${v.maxPrice ?? null}::bigint is null or s.min_price_pesewas<=${v.maxPrice ?? null})
 and (${v.billing ?? null}::text is null or s.billing::text=${v.billing ?? null})
 and (${v.maxDelivery ?? null}::int is null or exists(select 1 from jsonb_array_elements(s.tiers) t where (t->>'delivery_days')::int<=${v.maxDelivery ?? null}))
 ) ${exposure(v)}
 select jsonb_build_object('id',s.id,'slug',s.slug,'title',s.title,'price',s.min_price_pesewas,'cover',s.gallery->0,'billing',s.billing,'category',s.category_id,'freelancer',${freelancerJson}) || jsonb_build_object('newcomer',p.newcomer) data
 from page p join services s on s.id=p.id join freelancer_profiles fp on fp.user_id=s.freelancer_id join users u on u.id=fp.user_id
 order by p.pos`);
  return resultPage(Array.from(rows), v.page);
}
export async function searchFreelancers(
  raw: SearchInput = {},
  db: SearchConnection = getDatabase(),
): Promise<SearchPage<FreelancerResult>> {
  const v = searchInputSchema.parse(raw);
  const rows = await db.execute<{
    data: FreelancerResult;
  }>(sql`with q as(select websearch_to_tsquery('simple',${v.q}) tsq),matched as (
 select fp.user_id id,fp.user_id owner_id,fp.project_from_pesewas price,fp.created_at published,
 coalesce((fp.stats->>'rating_avg')::numeric,0) rating,(fp.stats->>'response_time_mins')::numeric response,
 case when ${v.q}='' then fp.ranking_score else .6*ts_rank_cd(fp.search,q.tsq)+.4*fp.ranking_score end score,
 fp.kyc_status='verified' and coalesce((fp.stats->>'completed_contracts')::int,0)<3 eligible
 from freelancer_profiles fp join users u on u.id=fp.user_id cross join q where ${profileFilters(v)}
 and (${v.q}='' or fp.search@@q.tsq or fp.headline % ${v.q} or ${v.q} <% fp.headline or fp.handle::text % ${v.q} or u.display_name ilike ${"%" + v.q.replace(/[\\%_]/g, "\\$&") + "%"})
 and (${v.category ?? null}::text is null or ${v.category ?? null}=any(fp.category_ids))
 and (${v.sub ?? null}::text is null or ${v.sub ?? null}=any(fp.subcategory_ids))
 and (${v.minPrice ?? null}::bigint is null or fp.project_from_pesewas>=${v.minPrice ?? null})
 and (${v.maxPrice ?? null}::bigint is null or fp.project_from_pesewas<=${v.maxPrice ?? null})
 ) ${exposure(v)}
 select ${freelancerJson} || jsonb_build_object('newcomer',p.newcomer) data
 from page p join freelancer_profiles fp on fp.user_id=p.id join users u on u.id=fp.user_id
 order by p.pos`);
  return resultPage(Array.from(rows), v.page);
}
export interface JobResult {
  id: string;
  title: string;
  description: string | null;
  categoryId: string;
  subcategoryId: string;
  skills: string[] | null;
  contractType: string;
  budgetKind: string;
  budgetMinPesewas: number | null;
  budgetMaxPesewas: number | null;
  startBy: string | null;
  durationDays: number | null;
  experienceLevel: string | null;
  locationMode: string;
  locationRegion: string | null;
  languagePrefs: string[] | null;
  proposalCount: number;
  proposalCap: number;
  publishedAt: string | null;
  clientSnapshot: {
    display_name: string;
    region: string | null;
    verified_phone: boolean;
    verified_payment: boolean;
  } | null;
  activeClient: boolean;
  invited: boolean;
}
export async function searchJobs(
  raw: SearchInput = {},
  viewerId: string | null = null,
  db: SearchConnection = getDatabase(),
): Promise<SearchPage<JobResult>> {
  const v = searchInputSchema.parse(raw);
  if (viewerId) {
    currentAuthContext(viewerId);
    const [viewer] = await db
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.id, viewerId), eq(users.status, "active")));
    if (!viewer) throw new DomainError("FORBIDDEN");
  }
  const rows = await db.execute<{
    data: JobResult;
  }>(sql`with q as(select websearch_to_tsquery('simple',${v.q}) tsq)
 select jsonb_build_object('id',j.id,'title',j.title,'description',j.description,'categoryId',j.category_id,'subcategoryId',j.subcategory_id,'skills',j.skills,
 'contractType',j.contract_type,'budgetKind',j.budget_kind,'budgetMinPesewas',j.budget_min_pesewas,'budgetMaxPesewas',j.budget_max_pesewas,
 'startBy',j.start_by,'durationDays',j.duration_days,'experienceLevel',j.experience_level,'locationMode',j.location_mode,'locationRegion',j.location_region,
 'languagePrefs',j.language_prefs,'proposalCount',j.proposal_count,'proposalCap',j.proposal_cap,'publishedAt',j.published_at,
 'clientSnapshot',jsonb_build_object('display_name',u.display_name,'region',j.client_snapshot->>'region','verified_phone',j.client_snapshot->'verified_phone','verified_payment',j.client_snapshot->'verified_payment'),
 'activeClient',j.last_client_activity_at>now()-interval '7 days','invited',exists(select 1 from job_invites i where i.job_id=j.id and i.freelancer_id=${viewerId}::uuid)) data
 from jobs j join users u on u.id=j.client_id cross join q where j.status='open' and u.status='active'
 and (j.visibility='public' or exists(select 1 from job_invites i where i.job_id=j.id and i.freelancer_id=${viewerId}::uuid))
 and (${v.q}='' or j.search@@q.tsq or j.title % ${v.q} or ${v.q} <% j.title)
 and (${v.category ?? null}::text is null or j.category_id=${v.category ?? null})
 and (${v.sub ?? null}::text is null or j.subcategory_id=${v.sub ?? null})
 and (${v.contractType ?? null}::text is null or j.contract_type::text=${v.contractType ?? null})
 and (${v.experienceLevel ?? null}::text is null or j.experience_level::text=${v.experienceLevel ?? null})
 and (${v.locationMode ?? null}::text is null or j.location_mode::text=${v.locationMode ?? null})
 and (${v.region ?? null}::text is null or j.location_region::text=${v.region ?? null})
 and (${v.language ?? null}::text is null or ${v.language ?? null}=any(j.language_prefs))
 and (${v.minBudget ?? null}::bigint is null or j.budget_min_pesewas>=${v.minBudget ?? null})
 and (${v.maxBudget ?? null}::bigint is null or j.budget_max_pesewas<=${v.maxBudget ?? null})
 order by case when ${v.sort}='relevance' then ts_rank_cd(j.search,q.tsq) end desc,
 case when ${v.sort}='budget' then j.budget_max_pesewas end desc nulls last,j.published_at desc,j.id limit 26 offset ${(v.page - 1) * 25}`);
  return resultPage(Array.from(rows), v.page);
}
export interface Suggestion {
  id: string;
  label: string;
  href: string;
}
export async function suggest(
  query: string,
  db: SearchConnection = getDatabase(),
): Promise<Suggestion[]> {
  const q = query.trim().slice(0, 120);
  if (q.length < 2) return [];
  const rows = await db.execute<
    Suggestion & Record<string, unknown>
  >(sql`select id,label,href from (
 select s.id::text id,s.title label,'/s/'||s.slug href,similarity(s.title,${q}) score from services s join freelancer_profiles fp on fp.user_id=s.freelancer_id join users u on u.id=fp.user_id where s.status='published' and ${profileFilters(searchInputSchema.parse({}))} and (s.title % ${q} or s.title ilike ${q + "%"})
 union all select fp.user_id::text,fp.handle::text,'/f/'||fp.handle,similarity(fp.handle::text,${q}) from freelancer_profiles fp join users u on u.id=fp.user_id where ${profileFilters(searchInputSchema.parse({}))} and (fp.handle::text % ${q} or fp.handle::text ilike ${q + "%"})
 union all select c.id,c.name_key,'/browse/'||c.id,similarity(replace(c.id,'-',' '),${q}) from categories c where (replace(c.id,'-',' ') % ${q} or replace(c.id,'-',' ') ilike ${q + "%"})
 ) candidates order by score desc,id limit 8`);
  return Array.from(rows);
}
export async function platformMeanRating(db: SearchConnection = getDatabase()) {
  const rows = await db.execute<{ mean: number | null }>(
    sql`select avg(overall)::float8 mean from reviews where status='published'`,
  );
  return rows[0]?.mean ?? 4.5;
}
export async function recomputeRanking(
  userId: string,
  db: SearchConnection = getDatabase(),
  mean?: number,
) {
  const [p] = await db
    .select()
    .from(freelancerProfiles)
    .where(eq(freelancerProfiles.userId, userId));
  if (!p) return;
  const stats = p.stats as Record<string, number | string | undefined>,
    availability = p.availability as { status?: string };
  const num = (key: string) =>
    typeof stats[key] === "number" ? stats[key] : undefined;
  const activity =
    typeof stats.last_completed_at === "string"
      ? new Date(
          Math.max(p.updatedAt.getTime(), Date.parse(stats.last_completed_at)),
        )
      : p.updatedAt;
  const score = rankingScore(
    {
      ratingAvg: num("rating_avg"),
      ratingCount: num("rating_count"),
      completedContracts: num("completed_contracts"),
      responseTimeMins: num("response_time_mins"),
      onTimeRate: num("on_time_rate"),
      verified: p.kycStatus === "verified",
      credential: readBadges(p.badges).some(
        (b) =>
          b.type !== "verified_id" &&
          (!b.expires_at || Date.parse(b.expires_at) > Date.now()),
      ),
      lastActivity: activity,
      availability: availability.status ?? "available",
    },
    new Date(),
    mean ?? (await platformMeanRating(db)),
  );
  await db
    .update(freelancerProfiles)
    .set({ rankingScore: String(score), updatedAt: p.updatedAt })
    .where(eq(freelancerProfiles.userId, userId));
  return score;
}
export async function publicFreelancerCards(
  ids: readonly string[],
  db: SearchConnection = getDatabase(),
): Promise<FreelancerResult[]> {
  if (!ids.length) return [];
  if (ids.length > 25) throw new DomainError("VALIDATION");
  const rows = await db.execute<{ data: FreelancerResult }>(
    sql`select ${freelancerJson}||jsonb_build_object('newcomer',false) data from freelancer_profiles fp join users u on u.id=fp.user_id where fp.user_id in (${sql.join(
      ids.map((id) => sql`${id}::uuid`),
      sql`,`,
    )}) and ${profileFilters(searchInputSchema.parse({}))} order by fp.user_id`,
  );
  return Array.from(rows).map((x) => x.data);
}
