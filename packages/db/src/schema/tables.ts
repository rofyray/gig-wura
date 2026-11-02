import { sql } from "drizzle-orm";
import {
  pgTable,
  pgSchema,
  uuid,
  text,
  boolean,
  integer,
  bigint,
  jsonb,
  timestamp,
  date,
  numeric,
  customType,
  primaryKey,
  unique,
  index,
  uniqueIndex,
  check,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";
import * as enums from "./enums";
const citext = customType<{ data: string }>({ dataType: () => "citext" });
const tsvector = customType<{ data: string }>({ dataType: () => "tsvector" });
const authUsers = pgSchema("auth").table("users", {
  id: uuid("id").primaryKey(),
});

export const users = pgTable(
  "users",
  {
    id: uuid("id")
      .primaryKey()
      .references((): AnyPgColumn => authUsers.id, { onDelete: "cascade" }),
    displayName: text("display_name").notNull(),
    avatarPath: text("avatar_path"),
    email: text("email"),
    phoneE164: text("phone_e164"),
    phoneVerifiedAt: timestamp("phone_verified_at", { withTimezone: true }),
    isClient: boolean("is_client").notNull().default(false),
    isFreelancer: boolean("is_freelancer").notNull().default(false),
    activeMode: enums.userMode("active_mode").notNull().default("client"),
    status: enums.userStatus("status").notNull().default("active"),
    suspension: jsonb("suspension"),
    locale: text("locale").notNull().default("en-GH"),
    notificationPrefs: jsonb("notification_prefs").notNull().default({}),
    onboarding: jsonb("onboarding").notNull().default({}),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [unique("users_phone_e164_key").on(t.phoneE164)],
).enableRLS();

export const clientProfiles = pgTable(
  "client_profiles",
  {
    userId: uuid("user_id")
      .primaryKey()
      .references((): AnyPgColumn => users.id, { onDelete: "restrict" }),
    name: text("name"),
    businessName: text("business_name"),
    entityType: enums.entityType("entity_type"),
    industry: text("industry"),
    teamSize: text("team_size"),
    region: enums.ghanaRegion("region"),
    city: text("city"),
    links: jsonb("links"),
    verifiedPhone: boolean("verified_phone").notNull().default(false),
    verifiedPayment: boolean("verified_payment").notNull().default(false),
    stats: jsonb("stats").notNull().default({}),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  () => [],
).enableRLS();

export const freelancerProfiles = pgTable(
  "freelancer_profiles",
  {
    userId: uuid("user_id")
      .primaryKey()
      .references((): AnyPgColumn => users.id, { onDelete: "restrict" }),
    handle: citext("handle").notNull(),
    headline: text("headline"),
    bio: text("bio"),
    region: enums.ghanaRegion("region"),
    city: text("city"),
    languages: jsonb("languages").notNull().default([]),
    categoryIds: text("category_ids").array().notNull().default([]),
    subcategoryIds: text("subcategory_ids").array(),
    skills: text("skills").array(),
    tools: text("tools").array(),
    hourlyGuidePesewas: bigint("hourly_guide_pesewas", { mode: "number" }),
    projectFromPesewas: bigint("project_from_pesewas", { mode: "number" }),
    monthlyFromPesewas: bigint("monthly_from_pesewas", { mode: "number" }),
    availability: jsonb("availability")
      .notNull()
      .default({ status: "available" }),
    experience: jsonb("experience").default([]),
    education: jsonb("education").default([]),
    certifications: jsonb("certifications").default([]),
    applicationStatus: enums
      .applicationStatus("application_status")
      .notNull()
      .default("draft"),
    application: jsonb("application").default({}),
    kycStatus: enums.kycStatus("kyc_status").notNull().default("none"),
    kycVerifiedAt: timestamp("kyc_verified_at", { withTimezone: true }),
    badges: jsonb("badges").notNull().default([]),
    published: boolean("published").notNull().default(false),
    stats: jsonb("stats").notNull().default({}),
    rankingScore: numeric("ranking_score").notNull().default("0"),
    search: tsvector("search"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    check(
      "freelancer_profiles_hourly_guide_pesewas_nonnegative",
      sql`${t.hourlyGuidePesewas} >= 0`,
    ),
    check(
      "freelancer_profiles_project_from_pesewas_nonnegative",
      sql`${t.projectFromPesewas} >= 0`,
    ),
    check(
      "freelancer_profiles_monthly_from_pesewas_nonnegative",
      sql`${t.monthlyFromPesewas} >= 0`,
    ),
    unique("freelancer_profiles_handle_key").on(t.handle),
    check("freelancer_profiles_check_0", sql`handle ~ '^[a-z0-9-]{3,30}$'`),
    check("freelancer_profiles_check_1", sql`char_length(headline)<=70`),
    check("freelancer_profiles_check_2", sql`char_length(bio)<=1200`),
    check("freelancer_profiles_check_3", sql`cardinality(skills)<=15`),
    check("freelancer_profiles_check_4", sql`cardinality(tools)<=15`),
    index("freelancer_profiles_published_ranking_score_idx").on(
      t.published,
      t.rankingScore,
    ),
    index("freelancer_profiles_application_status_idx").on(t.applicationStatus),
    index("freelancer_profiles_application_queue_idx").on(
      t.applicationStatus,
      sql`(${t.application}->>'submitted_at')`,
    ),
    index("freelancer_profiles_search_idx").using("gin", t.search),
  ],
).enableRLS();

export const portfolioItems = pgTable(
  "portfolio_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references((): AnyPgColumn => freelancerProfiles.userId, {
        onDelete: "restrict",
      }),
    title: text("title").notNull(),
    description: text("description"),
    categoryId: text("category_id").references(
      (): AnyPgColumn => categories.id,
      { onDelete: "restrict" },
    ),
    media: jsonb("media").notNull().default([]),
    link: text("link"),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  () => [],
).enableRLS();

export const payoutMethods = pgTable(
  "payout_methods",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references((): AnyPgColumn => users.id, { onDelete: "restrict" }),
    type: enums.payoutMethodType("type").notNull(),
    bankCode: text("bank_code").notNull(),
    accountNumberMasked: text("account_number_masked").notNull(),
    accountNumberHash: text("account_number_hash").notNull(),
    accountName: text("account_name").notNull(),
    recipientCode: text("recipient_code").notNull(),
    heldForReview: boolean("held_for_review").notNull().default(false),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    isDefault: boolean("is_default").notNull().default(false),
    verifiedAt: timestamp("verified_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    uniqueIndex("payout_methods_active_owner_account_key")
      .on(t.userId, t.type, t.accountNumberHash)
      .where(sql`${t.deletedAt} is null`),
  ],
).enableRLS();

export const blocks = pgTable(
  "blocks",
  {
    blockerId: uuid("blocker_id")
      .notNull()
      .references((): AnyPgColumn => users.id, { onDelete: "restrict" }),
    blockedId: uuid("blocked_id")
      .notNull()
      .references((): AnyPgColumn => users.id, { onDelete: "restrict" }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.blockerId, t.blockedId] }),
    check("blocks_check_0", sql`blocker_id <> blocked_id`),
  ],
).enableRLS();

export const proposalAllowances = pgTable(
  "proposal_allowances",
  {
    userId: uuid("user_id")
      .notNull()
      .references((): AnyPgColumn => users.id, { onDelete: "restrict" }),
    period: text("period").notNull(),
    used: integer("used").notNull().default(0),
    limit: integer("limit").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.period] }),
    check("proposal_allowances_check_0", sql`used >= 0`),
    check("proposal_allowances_check_1", sql`"limit" >= 0`),
    check("proposal_allowances_check_2", sql`used <= "limit"`),
  ],
).enableRLS();

export const kycVerifications = pgTable(
  "kyc_verifications",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references((): AnyPgColumn => users.id, { onDelete: "restrict" }),
    provider: enums.kycProvider("provider").notNull(),
    providerJobId: text("provider_job_id"),
    status: enums.kycStatus("status").notNull().default("initiated"),
    resultCode: text("result_code"),
    checks: jsonb("checks"),
    verifiedName: text("verified_name"),
    maskedIdNumber: text("masked_id_number"),
    idNumberHash: text("id_number_hash"),
    attempt: integer("attempt").notNull(),
    consentAt: timestamp("consent_at", { withTimezone: true }).notNull(),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    unique("kyc_verifications_provider_job_id_key").on(t.providerJobId),
    check("kyc_verifications_check_0", sql`attempt > 0`),
    uniqueIndex("kyc_verified_id_unique")
      .on(t.idNumberHash)
      .where(sql`status='verified'`),
  ],
).enableRLS();

export const credentials = pgTable(
  "credentials",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references((): AnyPgColumn => users.id, { onDelete: "restrict" }),
    body: enums.credentialBody("body").notNull(),
    memberNumber: text("member_number").notNull(),
    claimsPractisingLicence: boolean("claims_practising_licence")
      .notNull()
      .default(false),
    evidencePath: text("evidence_path"),
    status: enums.credentialStatus("status").notNull().default("submitted"),
    reviewedBy: uuid("reviewed_by").references((): AnyPgColumn => users.id, {
      onDelete: "restrict",
    }),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    note: text("note"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    check(
      "credentials_evidence_owner_check",
      sql`${t.evidencePath} is null or (
      char_length(${t.evidencePath}) <= 1024
      and ${t.evidencePath} like ${t.userId}::text || '/%'
      and ${t.evidencePath} !~ '/($|/)'
      and ${t.evidencePath} !~ '(^|/)\\.{1,2}(/|$)'
      and position(':' in ${t.evidencePath}) = 0
      and position(chr(92) in ${t.evidencePath}) = 0
      and ${t.evidencePath} !~ '[%?#[:cntrl:]]'
    )`,
    ),
  ],
).enableRLS();

export const categories = pgTable(
  "categories",
  {
    id: text("id").primaryKey(),
    slug: text("slug").notNull(),
    nameKey: text("name_key").notNull(),
    descriptionKey: text("description_key").notNull(),
    icon: text("icon").notNull(),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  () => [],
).enableRLS();

export const subcategories = pgTable(
  "subcategories",
  {
    id: text("id").primaryKey(),
    categoryId: text("category_id")
      .notNull()
      .references((): AnyPgColumn => categories.id, { onDelete: "restrict" }),
    slug: text("slug").notNull(),
    nameKey: text("name_key").notNull(),
    sortOrder: integer("sort_order").notNull().default(0),
    restrictedTo: enums.badgeType("restricted_to"),
    archived: boolean("archived").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  () => [],
).enableRLS();

export const templates = pgTable(
  "templates",
  {
    id: text("id").primaryKey(),
    kind: enums.templateKind("kind").notNull(),
    subcategoryId: text("subcategory_id")
      .notNull()
      .references((): AnyPgColumn => subcategories.id, {
        onDelete: "restrict",
      }),
    titleKey: text("title_key").notNull(),
    body: jsonb("body").notNull().default({}),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  () => [],
).enableRLS();

export const platformConfig = pgTable(
  "platform_config",
  {
    id: integer("id").primaryKey().default(1),
    version: integer("version").notNull().default(1),
    platformFeeBps: integer("platform_fee_bps").notNull().default(1000),
    processingFeeBps: integer("processing_fee_bps").notNull().default(195),
    timers: jsonb("timers").notNull().default({}),
    limits: jsonb("limits").notNull().default({}),
    flags: jsonb("flags").notNull().default({}),
    updatedBy: uuid("updated_by").references((): AnyPgColumn => users.id, {
      onDelete: "restrict",
    }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  () => [
    check("platform_config_check_0", sql`id=1`),
    check("platform_config_check_1", sql`version>0`),
    check("platform_config_check_2", sql`platform_fee_bps between 0 and 10000`),
    check(
      "platform_config_check_3",
      sql`processing_fee_bps between 0 and 10000`,
    ),
  ],
).enableRLS();

export const platformConfigHistory = pgTable(
  "platform_config_history",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    version: integer("version").notNull(),
    snapshot: jsonb("snapshot").notNull(),
    updatedBy: uuid("updated_by").references((): AnyPgColumn => users.id, {
      onDelete: "restrict",
    }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [unique("platform_config_history_version_key").on(t.version)],
).enableRLS();

export const services = pgTable(
  "services",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    freelancerId: uuid("freelancer_id")
      .notNull()
      .references((): AnyPgColumn => users.id, { onDelete: "restrict" }),
    status: enums.serviceStatus("status").notNull().default("draft"),
    title: text("title").notNull(),
    slug: citext("slug"),
    categoryId: text("category_id")
      .notNull()
      .references((): AnyPgColumn => categories.id, { onDelete: "restrict" }),
    subcategoryId: text("subcategory_id")
      .notNull()
      .references((): AnyPgColumn => subcategories.id, {
        onDelete: "restrict",
      }),
    description: text("description"),
    gallery: jsonb("gallery").notNull().default([]),
    tags: text("tags").array().notNull().default([]),
    billing: enums.serviceBilling("billing").notNull().default("one_off"),
    tiers: jsonb("tiers").notNull().default([]),
    requirements: jsonb("requirements").notNull().default([]),
    moderation: jsonb("moderation"),
    stats: jsonb("stats").notNull().default({}),
    freelancerSnapshot: jsonb("freelancer_snapshot"),
    minPricePesewas: bigint("min_price_pesewas", { mode: "number" }),
    search: tsvector("search"),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    check(
      "services_min_price_pesewas_nonnegative",
      sql`${t.minPricePesewas} >= 0`,
    ),
    unique("services_slug_key").on(t.slug),
    check("services_check_0", sql`char_length(title) between 15 and 80`),
    check("services_check_1", sql`char_length(description)<=1500`),
    check("services_check_2", sql`cardinality(tags)<=5`),
    check(
      "services_check_3",
      sql`jsonb_typeof(gallery)='array' and jsonb_array_length(gallery)<=4`,
    ),
    check(
      "services_check_4",
      sql`jsonb_typeof(tiers)='array' and jsonb_array_length(tiers) between 1 and 3`,
    ),
    check(
      "services_gallery_count",
      sql`jsonb_typeof(gallery)='array' and jsonb_array_length(gallery)<=4 and (status='draft' or jsonb_array_length(gallery)>=1)`,
    ),
    check("services_tiers_valid", sql`private.valid_service_tiers(tiers)`),
    check(
      "services_check_5",
      sql`jsonb_typeof(requirements)='array' and jsonb_array_length(requirements)<=10`,
    ),
    index("services_status_category_id_published_at_idx").on(
      t.status,
      t.categoryId,
      t.publishedAt,
    ),
    index("services_status_subcategory_id_min_price_pesewas_idx").on(
      t.status,
      t.subcategoryId,
      t.minPricePesewas,
    ),
    index("services_freelancer_id_status_idx").on(t.freelancerId, t.status),
    index("services_search_idx").using("gin", t.search),
  ],
).enableRLS();

export const jobs = pgTable(
  "jobs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    clientId: uuid("client_id")
      .notNull()
      .references((): AnyPgColumn => users.id, { onDelete: "restrict" }),
    status: enums.jobStatus("status").notNull().default("draft"),
    title: text("title").notNull(),
    description: text("description"),
    categoryId: text("category_id")
      .notNull()
      .references((): AnyPgColumn => categories.id, { onDelete: "restrict" }),
    subcategoryId: text("subcategory_id")
      .notNull()
      .references((): AnyPgColumn => subcategories.id, {
        onDelete: "restrict",
      }),
    skills: text("skills").array(),
    contractType: enums
      .contractType("contract_type")
      .notNull()
      .default("milestones"),
    budgetKind: enums.budgetKind("budget_kind").notNull().default("fixed"),
    budgetMinPesewas: bigint("budget_min_pesewas", { mode: "number" }),
    budgetMaxPesewas: bigint("budget_max_pesewas", { mode: "number" }),
    startBy: date("start_by"),
    durationDays: integer("duration_days"),
    experienceLevel: enums.experienceLevel("experience_level"),
    visibility: enums.jobVisibility("visibility").notNull().default("public"),
    locationMode: enums
      .locationMode("location_mode")
      .notNull()
      .default("remote"),
    locationRegion: enums.ghanaRegion("location_region"),
    languagePrefs: text("language_prefs").array(),
    attachments: jsonb("attachments").notNull().default([]),
    templateId: text("template_id").references(
      (): AnyPgColumn => templates.id,
      { onDelete: "restrict" },
    ),
    proposalCount: integer("proposal_count").notNull().default(0),
    proposalCap: integer("proposal_cap").notNull().default(25),
    clientSnapshot: jsonb("client_snapshot"),
    moderation: jsonb("moderation"),
    search: tsvector("search"),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    closedAt: timestamp("closed_at", { withTimezone: true }),
    lastClientActivityAt: timestamp("last_client_activity_at", {
      withTimezone: true,
    }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    check(
      "jobs_budget_min_pesewas_nonnegative",
      sql`${t.budgetMinPesewas} >= 0`,
    ),
    check(
      "jobs_budget_max_pesewas_nonnegative",
      sql`${t.budgetMaxPesewas} >= 0`,
    ),
    check("jobs_check_0", sql`budget_max_pesewas >= budget_min_pesewas`),
    check("jobs_check_1", sql`proposal_count>=0`),
    check("jobs_check_2", sql`proposal_cap>0`),
    index("jobs_status_visibility_category_id_published_at_idx").on(
      t.status,
      t.visibility,
      t.categoryId,
      t.publishedAt,
    ),
    index("jobs_client_id_created_at_idx").on(t.clientId, t.createdAt),
    index("jobs_search_idx").using("gin", t.search),
  ],
).enableRLS();

export const jobInvites = pgTable(
  "job_invites",
  {
    jobId: uuid("job_id")
      .notNull()
      .references((): AnyPgColumn => jobs.id, { onDelete: "restrict" }),
    freelancerId: uuid("freelancer_id")
      .notNull()
      .references((): AnyPgColumn => users.id, { onDelete: "restrict" }),
    invitedBy: uuid("invited_by")
      .notNull()
      .references((): AnyPgColumn => users.id, { onDelete: "restrict" }),
    source: text("source").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.jobId, t.freelancerId] })],
).enableRLS();

export const proposals = pgTable(
  "proposals",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    jobId: uuid("job_id")
      .notNull()
      .references((): AnyPgColumn => jobs.id, { onDelete: "restrict" }),
    clientId: uuid("client_id")
      .notNull()
      .references((): AnyPgColumn => users.id, { onDelete: "restrict" }),
    freelancerId: uuid("freelancer_id")
      .notNull()
      .references((): AnyPgColumn => users.id, { onDelete: "restrict" }),
    status: enums.proposalStatus("status").notNull().default("submitted"),
    coverLetter: text("cover_letter").notNull(),
    pricing: jsonb("pricing").notNull(),
    timelineDays: integer("timeline_days"),
    attachments: jsonb("attachments").notNull().default([]),
    feePreview: jsonb("fee_preview").notNull(),
    declineReason: enums.declineReason("decline_reason"),
    freelancerSnapshot: jsonb("freelancer_snapshot"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    unique("proposals_job_id_freelancer_id_key").on(t.jobId, t.freelancerId),
    check(
      "proposals_check_0",
      sql`char_length(cover_letter) between 50 and 2000`,
    ),
    index("proposals_job_id_status_created_at_idx").on(
      t.jobId,
      t.status,
      t.createdAt,
    ),
    index("proposals_freelancer_id_created_at_idx").on(
      t.freelancerId,
      t.createdAt,
    ),
  ],
).enableRLS();

export const conciergeRequests = pgTable(
  "concierge_requests",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    clientId: uuid("client_id").references((): AnyPgColumn => users.id, {
      onDelete: "restrict",
    }),
    contact: jsonb("contact").notNull(),
    need: text("need").notNull(),
    categoryId: text("category_id").references(
      (): AnyPgColumn => categories.id,
      { onDelete: "restrict" },
    ),
    budgetHint: text("budget_hint"),
    timelineHint: text("timeline_hint"),
    status: enums.conciergeStatus("status").notNull().default("new"),
    shortlist: jsonb("shortlist").notNull().default([]),
    assignedTo: uuid("assigned_to").references((): AnyPgColumn => users.id, {
      onDelete: "restrict",
    }),
    internalNotes: text("internal_notes"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("concierge_requests_status_created_at_idx").on(t.status, t.createdAt),
  ],
).enableRLS();

export const offers = pgTable(
  "offers",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    clientId: uuid("client_id")
      .notNull()
      .references((): AnyPgColumn => users.id, { onDelete: "restrict" }),
    freelancerId: uuid("freelancer_id")
      .notNull()
      .references((): AnyPgColumn => users.id, { onDelete: "restrict" }),
    createdBy: enums.partyRole("created_by").notNull(),
    source: enums.contractSource("source").notNull(),
    proposalId: uuid("proposal_id").references(
      (): AnyPgColumn => proposals.id,
      { onDelete: "restrict" },
    ),
    jobId: uuid("job_id").references((): AnyPgColumn => jobs.id, {
      onDelete: "restrict",
    }),
    serviceId: uuid("service_id").references((): AnyPgColumn => services.id, {
      onDelete: "restrict",
    }),
    conciergeRequestId: uuid("concierge_request_id").references(
      (): AnyPgColumn => conciergeRequests.id,
      { onDelete: "restrict" },
    ),
    terms: jsonb("terms").notNull(),
    status: enums.offerStatus("status").notNull().default("sent"),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    respondedAt: timestamp("responded_at", { withTimezone: true }),
    contractId: uuid("contract_id").references(
      (): AnyPgColumn => contracts.id,
      { onDelete: "restrict" },
    ),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  () => [],
).enableRLS();

export const contracts = pgTable(
  "contracts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    clientId: uuid("client_id")
      .notNull()
      .references((): AnyPgColumn => users.id, { onDelete: "restrict" }),
    freelancerId: uuid("freelancer_id")
      .notNull()
      .references((): AnyPgColumn => users.id, { onDelete: "restrict" }),
    source: enums.contractSource("source").notNull(),
    serviceId: uuid("service_id").references((): AnyPgColumn => services.id, {
      onDelete: "restrict",
    }),
    tierKey: text("tier_key"),
    jobId: uuid("job_id").references((): AnyPgColumn => jobs.id, {
      onDelete: "restrict",
    }),
    offerId: uuid("offer_id").references((): AnyPgColumn => offers.id, {
      onDelete: "restrict",
    }),
    title: text("title").notNull(),
    description: text("description"),
    type: enums.contractType("type").notNull(),
    state: enums.contractState("state").notNull().default("active"),
    requirements: jsonb("requirements").notNull().default({}),
    revisionsPerDelivery: integer("revisions_per_delivery")
      .notNull()
      .default(0),
    platformFeeBps: integer("platform_fee_bps").notNull(),
    processingFeeBps: integer("processing_fee_bps").notNull(),
    configVersion: integer("config_version").notNull(),
    clientEntityType: enums.entityType("client_entity_type").notNull(),
    valuePesewas: bigint("value_pesewas", { mode: "number" })
      .notNull()
      .default(0),
    fundedPesewas: bigint("funded_pesewas", { mode: "number" })
      .notNull()
      .default(0),
    releasedPesewas: bigint("released_pesewas", { mode: "number" })
      .notNull()
      .default(0),
    refundedPesewas: bigint("refunded_pesewas", { mode: "number" })
      .notNull()
      .default(0),
    monthly: jsonb("monthly"),
    currentMilestoneId: uuid("current_milestone_id").references(
      (): AnyPgColumn => milestones.id,
      { onDelete: "restrict" },
    ),
    endedBy: text("ended_by"),
    endReason: text("end_reason"),
    reviewWindowClosesAt: timestamp("review_window_closes_at", {
      withTimezone: true,
    }),
    startedAt: timestamp("started_at", { withTimezone: true }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    check("contracts_value_pesewas_nonnegative", sql`${t.valuePesewas} >= 0`),
    check("contracts_funded_pesewas_nonnegative", sql`${t.fundedPesewas} >= 0`),
    check(
      "contracts_released_pesewas_nonnegative",
      sql`${t.releasedPesewas} >= 0`,
    ),
    check(
      "contracts_refunded_pesewas_nonnegative",
      sql`${t.refundedPesewas} >= 0`,
    ),
    check("contracts_check_0", sql`client_id<>freelancer_id`),
    check("contracts_check_1", sql`platform_fee_bps between 0 and 10000`),
    check("contracts_check_2", sql`processing_fee_bps between 0 and 10000`),
    check("contracts_check_3", sql`revisions_per_delivery>=0`),
    index("contracts_client_id_updated_at_idx").on(t.clientId, t.updatedAt),
    index("contracts_freelancer_id_updated_at_idx").on(
      t.freelancerId,
      t.updatedAt,
    ),
  ],
).enableRLS();

export const milestones = pgTable(
  "milestones",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    contractId: uuid("contract_id")
      .notNull()
      .references((): AnyPgColumn => contracts.id, { onDelete: "restrict" }),
    seq: integer("seq").notNull(),
    kind: enums.milestoneKind("kind").notNull(),
    title: text("title").notNull(),
    description: text("description"),
    amountPesewas: bigint("amount_pesewas", { mode: "number" }).notNull(),
    state: enums.milestoneState("state").notNull().default("scheduled"),
    cycleStart: date("cycle_start"),
    cycleEnd: date("cycle_end"),
    dueDate: date("due_date"),
    paymentId: uuid("payment_id").references((): AnyPgColumn => payments.id, {
      onDelete: "restrict",
    }),
    fundedAt: timestamp("funded_at", { withTimezone: true }),
    submittedAt: timestamp("submitted_at", { withTimezone: true }),
    autoApproveAt: timestamp("auto_approve_at", { withTimezone: true }),
    revisionsUsed: integer("revisions_used").notNull().default(0),
    approvedAt: timestamp("approved_at", { withTimezone: true }),
    approvedBy: enums.approvalActor("approved_by"),
    releasedAt: timestamp("released_at", { withTimezone: true }),
    releasedToFreelancerPesewas: bigint("released_to_freelancer_pesewas", {
      mode: "number",
    }),
    platformFeePesewas: bigint("platform_fee_pesewas", { mode: "number" }),
    refundedPesewas: bigint("refunded_pesewas", { mode: "number" })
      .notNull()
      .default(0),
    checklist: jsonb("checklist"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    check(
      "milestones_amount_pesewas_nonnegative",
      sql`${t.amountPesewas} >= 0`,
    ),
    check(
      "milestones_released_to_freelancer_pesewas_nonnegative",
      sql`${t.releasedToFreelancerPesewas} >= 0`,
    ),
    check(
      "milestones_platform_fee_pesewas_nonnegative",
      sql`${t.platformFeePesewas} >= 0`,
    ),
    check(
      "milestones_refunded_pesewas_nonnegative",
      sql`${t.refundedPesewas} >= 0`,
    ),
    unique("milestones_contract_id_seq_key").on(t.contractId, t.seq),
    check("milestones_check_0", sql`amount_pesewas>0`),
    check("milestones_check_1", sql`seq>0`),
    check("milestones_check_2", sql`revisions_used>=0`),
    check("milestones_check_3", sql`refunded_pesewas<=amount_pesewas`),
    index("milestones_state_idx").on(t.state),
  ],
).enableRLS();

export const deliveries = pgTable(
  "deliveries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    contractId: uuid("contract_id")
      .notNull()
      .references((): AnyPgColumn => contracts.id, { onDelete: "restrict" }),
    milestoneId: uuid("milestone_id")
      .notNull()
      .references((): AnyPgColumn => milestones.id, { onDelete: "restrict" }),
    message: text("message").notNull(),
    files: jsonb("files").notNull().default([]),
    links: text("links").array(),
    status: enums.deliveryStatus("status").notNull().default("submitted"),
    clientFeedback: text("client_feedback"),
    respondedAt: timestamp("responded_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  () => [],
).enableRLS();

export const contractRequests = pgTable(
  "contract_requests",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    contractId: uuid("contract_id")
      .notNull()
      .references((): AnyPgColumn => contracts.id, { onDelete: "restrict" }),
    milestoneId: uuid("milestone_id").references(
      (): AnyPgColumn => milestones.id,
      { onDelete: "restrict" },
    ),
    type: enums.requestType("type").notNull(),
    amountPesewas: bigint("amount_pesewas", { mode: "number" }),
    requestedBy: uuid("requested_by")
      .notNull()
      .references((): AnyPgColumn => users.id, { onDelete: "restrict" }),
    reasonCode: text("reason_code").notNull(),
    note: text("note"),
    status: enums.requestStatus("status").notNull().default("open"),
    respondBy: timestamp("respond_by", { withTimezone: true }).notNull(),
    response: jsonb("response"),
    disputeId: uuid("dispute_id").references((): AnyPgColumn => disputes.id, {
      onDelete: "restrict",
    }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    check(
      "contract_requests_amount_pesewas_nonnegative",
      sql`${t.amountPesewas} >= 0`,
    ),
  ],
).enableRLS();

export const contractActivity = pgTable(
  "contract_activity",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    contractId: uuid("contract_id")
      .notNull()
      .references((): AnyPgColumn => contracts.id, { onDelete: "restrict" }),
    type: enums.activityType("type").notNull(),
    actorId: uuid("actor_id").references((): AnyPgColumn => users.id, {
      onDelete: "restrict",
    }),
    actorRole: enums.actorRole("actor_role").notNull(),
    payload: jsonb("payload").notNull().default({}),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  () => [],
).enableRLS();

export const payments = pgTable(
  "payments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    kind: enums.paymentKind("kind").notNull().default("milestone_funding"),
    contractId: uuid("contract_id")
      .notNull()
      .references((): AnyPgColumn => contracts.id, { onDelete: "restrict" }),
    milestoneId: uuid("milestone_id")
      .notNull()
      .references((): AnyPgColumn => milestones.id, { onDelete: "restrict" }),
    clientId: uuid("client_id")
      .notNull()
      .references((): AnyPgColumn => users.id, { onDelete: "restrict" }),
    freelancerId: uuid("freelancer_id")
      .notNull()
      .references((): AnyPgColumn => users.id, { onDelete: "restrict" }),
    amountPesewas: bigint("amount_pesewas", { mode: "number" }).notNull(),
    processingFeePesewas: bigint("processing_fee_pesewas", {
      mode: "number",
    }).notNull(),
    totalPesewas: bigint("total_pesewas", { mode: "number" }).notNull(),
    reference: text("reference").notNull(),
    attempt: integer("attempt").notNull(),
    status: enums.paymentStatus("status").notNull().default("initialized"),
    channel: text("channel"),
    paystackTransactionId: text("paystack_transaction_id"),
    paidAt: timestamp("paid_at", { withTimezone: true }),
    paystackFeesPesewas: bigint("paystack_fees_pesewas", { mode: "number" }),
    gatewayResponse: text("gateway_response"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    check("payments_amount_pesewas_nonnegative", sql`${t.amountPesewas} >= 0`),
    check(
      "payments_processing_fee_pesewas_nonnegative",
      sql`${t.processingFeePesewas} >= 0`,
    ),
    check("payments_total_pesewas_nonnegative", sql`${t.totalPesewas} >= 0`),
    check(
      "payments_paystack_fees_pesewas_nonnegative",
      sql`${t.paystackFeesPesewas} >= 0`,
    ),
    unique("payments_reference_key").on(t.reference),
    check("payments_check_0", sql`amount_pesewas>0`),
    check("payments_check_1", sql`attempt>0`),
    check(
      "payments_check_2",
      sql`total_pesewas=amount_pesewas+processing_fee_pesewas`,
    ),
    index("payments_contract_id_created_at_idx").on(t.contractId, t.createdAt),
  ],
).enableRLS();

export const refunds = pgTable(
  "refunds",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    paymentId: uuid("payment_id")
      .notNull()
      .references((): AnyPgColumn => payments.id, { onDelete: "restrict" }),
    milestoneId: uuid("milestone_id")
      .notNull()
      .references((): AnyPgColumn => milestones.id, { onDelete: "restrict" }),
    amountPesewas: bigint("amount_pesewas", { mode: "number" }).notNull(),
    reason: text("reason").notNull(),
    paystackRefundId: text("paystack_refund_id"),
    status: enums.refundStatus("status").notNull().default("queued"),
    requestedBy: uuid("requested_by").references((): AnyPgColumn => users.id, {
      onDelete: "restrict",
    }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    check("refunds_amount_pesewas_nonnegative", sql`${t.amountPesewas} >= 0`),
  ],
).enableRLS();

export const payouts = pgTable(
  "payouts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references((): AnyPgColumn => users.id, { onDelete: "restrict" }),
    amountPesewas: bigint("amount_pesewas", { mode: "number" }).notNull(),
    transferFeePesewas: bigint("transfer_fee_pesewas", { mode: "number" })
      .notNull()
      .default(0),
    payoutMethodId: uuid("payout_method_id")
      .notNull()
      .references((): AnyPgColumn => payoutMethods.id, {
        onDelete: "restrict",
      }),
    recipientCode: text("recipient_code").notNull(),
    reference: text("reference").notNull(),
    trigger: enums.payoutTrigger("trigger").notNull(),
    status: enums.payoutStatus("status").notNull().default("queued"),
    holdReason: text("hold_reason"),
    paystackTransferCode: text("paystack_transfer_code"),
    failureReason: text("failure_reason"),
    attempt: integer("attempt").notNull().default(1),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    check("payouts_amount_pesewas_nonnegative", sql`${t.amountPesewas} >= 0`),
    check(
      "payouts_transfer_fee_pesewas_nonnegative",
      sql`${t.transferFeePesewas} >= 0`,
    ),
    unique("payouts_reference_key").on(t.reference),
    check("payouts_check_0", sql`amount_pesewas>0`),
    check("payouts_check_1", sql`attempt>0`),
    index("payouts_user_id_created_at_idx").on(t.userId, t.createdAt),
    index("payouts_status_created_at_idx").on(t.status, t.createdAt),
  ],
).enableRLS();

export const clearingItems = pgTable(
  "clearing_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references((): AnyPgColumn => users.id, { onDelete: "restrict" }),
    contractId: uuid("contract_id")
      .notNull()
      .references((): AnyPgColumn => contracts.id, { onDelete: "restrict" }),
    milestoneId: uuid("milestone_id")
      .notNull()
      .references((): AnyPgColumn => milestones.id, { onDelete: "restrict" }),
    amountPesewas: bigint("amount_pesewas", { mode: "number" }).notNull(),
    availableAt: timestamp("available_at", { withTimezone: true }).notNull(),
    status: enums.clearingStatus("status").notNull().default("clearing"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    check(
      "clearing_items_amount_pesewas_nonnegative",
      sql`${t.amountPesewas} >= 0`,
    ),
  ],
).enableRLS();

export const ledgerAccounts = pgTable(
  "ledger_accounts",
  {
    id: text("id").primaryKey(),
    kind: enums.accountKind("kind").notNull(),
    balancePesewas: bigint("balance_pesewas", { mode: "number" })
      .notNull()
      .default(0),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  () => [
    check(
      "ledger_accounts_check_0",
      sql`not (id like 'hold:%' or id like 'wallet:%' or id='refunds:payable' or id like 'suspense:%') or balance_pesewas>=0`,
    ),
  ],
).enableRLS();

export const ledgerTransactions = pgTable(
  "ledger_transactions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    idempotencyKey: text("idempotency_key").notNull(),
    type: enums.ledgerTxType("type").notNull(),
    refs: jsonb("refs").notNull().default({}),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    unique("ledger_transactions_idempotency_key_key").on(t.idempotencyKey),
  ],
).enableRLS();

export const ledgerPostings = pgTable(
  "ledger_postings",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    transactionId: uuid("transaction_id")
      .notNull()
      .references((): AnyPgColumn => ledgerTransactions.id, {
        onDelete: "restrict",
      }),
    accountId: text("account_id")
      .notNull()
      .references((): AnyPgColumn => ledgerAccounts.id, {
        onDelete: "restrict",
      }),
    debitPesewas: bigint("debit_pesewas", { mode: "number" })
      .notNull()
      .default(0),
    creditPesewas: bigint("credit_pesewas", { mode: "number" })
      .notNull()
      .default(0),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    check(
      "ledger_postings_debit_pesewas_nonnegative",
      sql`${t.debitPesewas} >= 0`,
    ),
    check(
      "ledger_postings_credit_pesewas_nonnegative",
      sql`${t.creditPesewas} >= 0`,
    ),
    check(
      "ledger_postings_check_0",
      sql`(debit_pesewas=0) <> (credit_pesewas=0)`,
    ),
  ],
).enableRLS();

export const receipts = pgTable(
  "receipts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    number: text("number").notNull(),
    kind: enums.receiptKind("kind").notNull(),
    userId: uuid("user_id")
      .notNull()
      .references((): AnyPgColumn => users.id, { onDelete: "restrict" }),
    counterpartyName: text("counterparty_name").notNull(),
    lines: jsonb("lines").notNull(),
    totalPesewas: bigint("total_pesewas", { mode: "number" }).notNull(),
    contractId: uuid("contract_id").references(
      (): AnyPgColumn => contracts.id,
      { onDelete: "restrict" },
    ),
    paymentId: uuid("payment_id").references((): AnyPgColumn => payments.id, {
      onDelete: "restrict",
    }),
    payoutId: uuid("payout_id").references((): AnyPgColumn => payouts.id, {
      onDelete: "restrict",
    }),
    refundId: uuid("refund_id").references((): AnyPgColumn => refunds.id, {
      onDelete: "restrict",
    }),
    clientEntityType: enums.entityType("client_entity_type"),
    issuedAt: timestamp("issued_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    check("receipts_total_pesewas_nonnegative", sql`${t.totalPesewas} >= 0`),
    unique("receipts_number_key").on(t.number),
  ],
).enableRLS();

export const conversations = pgTable(
  "conversations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    kind: enums.conversationKind("kind").notNull(),
    userA: uuid("user_a")
      .notNull()
      .references((): AnyPgColumn => users.id, { onDelete: "restrict" }),
    userB: uuid("user_b")
      .notNull()
      .references((): AnyPgColumn => users.id, { onDelete: "restrict" }),
    contractId: uuid("contract_id").references(
      (): AnyPgColumn => contracts.id,
      { onDelete: "restrict" },
    ),
    context: jsonb("context"),
    hasContract: boolean("has_contract").notNull().default(false),
    lastMessage: jsonb("last_message"),
    unread: jsonb("unread").notNull().default({}),
    blockedBy: uuid("blocked_by").references((): AnyPgColumn => users.id, {
      onDelete: "restrict",
    }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    unique("conversations_contract_id_key").on(t.contractId),
    check("conversations_check_0", sql`user_a<user_b`),
    check(
      "conversations_check_1",
      sql`(kind='pair' and contract_id is null) or (kind='contract' and contract_id is not null)`,
    ),
    index("conversations_user_a_updated_at_idx").on(t.userA, t.updatedAt),
    index("conversations_user_b_updated_at_idx").on(t.userB, t.updatedAt),
    uniqueIndex("conversations_pair_unique")
      .on(t.kind, t.userA, t.userB)
      .where(sql`kind='pair'`),
  ],
).enableRLS();

export const messages = pgTable(
  "messages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    conversationId: uuid("conversation_id")
      .notNull()
      .references((): AnyPgColumn => conversations.id, {
        onDelete: "restrict",
      }),
    senderId: uuid("sender_id").references((): AnyPgColumn => users.id, {
      onDelete: "restrict",
    }),
    body: text("body"),
    masked: boolean("masked").notNull().default(false),
    attachments: jsonb("attachments").notNull().default([]),
    system: jsonb("system"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    check("messages_check_0", sql`char_length(body)<=4000`),
    check("messages_check_1", sql`body is not null or system is not null`),
    index("messages_conversation_id_created_at_idx").on(
      t.conversationId,
      t.createdAt,
    ),
  ],
).enableRLS();

export const messageReads = pgTable(
  "message_reads",
  {
    conversationId: uuid("conversation_id")
      .notNull()
      .references((): AnyPgColumn => conversations.id, {
        onDelete: "restrict",
      }),
    userId: uuid("user_id")
      .notNull()
      .references((): AnyPgColumn => users.id, { onDelete: "restrict" }),
    lastReadAt: timestamp("last_read_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.conversationId, t.userId] })],
).enableRLS();

export const notifications = pgTable(
  "notifications",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references((): AnyPgColumn => users.id, { onDelete: "restrict" }),
    type: enums.notifType("type").notNull(),
    titleKey: text("title_key").notNull(),
    bodyKey: text("body_key").notNull(),
    params: jsonb("params").notNull().default({}),
    href: text("href"),
    readAt: timestamp("read_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("notifications_unread_idx")
      .on(t.userId, t.createdAt)
      .where(sql`read_at is null`),
  ],
).enableRLS();

export const notificationOutbox = pgTable(
  "notification_outbox",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references((): AnyPgColumn => users.id, { onDelete: "restrict" }),
    channel: enums.outboxChannel("channel").notNull(),
    template: text("template").notNull(),
    params: jsonb("params").notNull().default({}),
    status: enums.outboxStatus("status").notNull().default("pending"),
    attempts: integer("attempts").notNull().default(0),
    lastError: text("last_error"),
    sendAfter: timestamp("send_after", { withTimezone: true })
      .notNull()
      .defaultNow(),
    lockedAt: timestamp("locked_at", { withTimezone: true }),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  () => [],
).enableRLS();

export const reviews = pgTable(
  "reviews",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    contractId: uuid("contract_id")
      .notNull()
      .references((): AnyPgColumn => contracts.id, { onDelete: "restrict" }),
    reviewerId: uuid("reviewer_id")
      .notNull()
      .references((): AnyPgColumn => users.id, { onDelete: "restrict" }),
    revieweeId: uuid("reviewee_id")
      .notNull()
      .references((): AnyPgColumn => users.id, { onDelete: "restrict" }),
    direction: enums.reviewDirection("direction").notNull(),
    ratings: jsonb("ratings").notNull(),
    overall: numeric("overall").notNull(),
    text: text("text").notNull(),
    status: enums.reviewStatus("status").notNull().default("sealed"),
    submittedAt: timestamp("submitted_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    reply: jsonb("reply"),
    hiddenReason: text("hidden_reason"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    unique("reviews_contract_id_reviewer_id_key").on(
      t.contractId,
      t.reviewerId,
    ),
    check("reviews_check_0", sql`char_length(text) between 10 and 1000`),
    check("reviews_check_1", sql`overall between 1 and 5`),
    check("reviews_check_2", sql`reviewer_id<>reviewee_id`),
    index("reviews_reviewee_id_status_published_at_idx").on(
      t.revieweeId,
      t.status,
      t.publishedAt,
    ),
  ],
).enableRLS();

export const disputes = pgTable(
  "disputes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    contractId: uuid("contract_id")
      .notNull()
      .references((): AnyPgColumn => contracts.id, { onDelete: "restrict" }),
    milestoneId: uuid("milestone_id")
      .notNull()
      .references((): AnyPgColumn => milestones.id, { onDelete: "restrict" }),
    requestId: uuid("request_id").references(
      (): AnyPgColumn => contractRequests.id,
      { onDelete: "restrict" },
    ),
    openedBy: uuid("opened_by")
      .notNull()
      .references((): AnyPgColumn => users.id, { onDelete: "restrict" }),
    againstId: uuid("against_id")
      .notNull()
      .references((): AnyPgColumn => users.id, { onDelete: "restrict" }),
    reasonCode: text("reason_code").notNull(),
    statement: text("statement").notNull(),
    evidence: jsonb("evidence").notNull().default([]),
    response: jsonb("response"),
    state: enums.disputeState("state").notNull().default("open"),
    amountPesewas: bigint("amount_pesewas", { mode: "number" }).notNull(),
    decision: jsonb("decision"),
    assignedTo: uuid("assigned_to").references((): AnyPgColumn => users.id, {
      onDelete: "restrict",
    }),
    targetDecisionAt: timestamp("target_decision_at", {
      withTimezone: true,
    }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    check("disputes_amount_pesewas_nonnegative", sql`${t.amountPesewas} >= 0`),
    index("disputes_state_target_decision_at_idx").on(
      t.state,
      t.targetDecisionAt,
    ),
  ],
).enableRLS();

export const reports = pgTable(
  "reports",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    reporterId: uuid("reporter_id")
      .notNull()
      .references((): AnyPgColumn => users.id, { onDelete: "restrict" }),
    targetType: enums.reportTarget("target_type").notNull(),
    targetId: uuid("target_id").notNull(),
    reasonCode: text("reason_code").notNull(),
    details: text("details"),
    status: enums.reportStatus("status").notNull().default("open"),
    action: text("action"),
    handledBy: uuid("handled_by").references((): AnyPgColumn => users.id, {
      onDelete: "restrict",
    }),
    handledAt: timestamp("handled_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [index("reports_status_created_at_idx").on(t.status, t.createdAt)],
).enableRLS();

export const safetyEvents = pgTable(
  "safety_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    type: enums.safetyEventType("type").notNull(),
    userId: uuid("user_id").references((): AnyPgColumn => users.id, {
      onDelete: "restrict",
    }),
    refs: jsonb("refs"),
    detail: jsonb("detail"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  () => [],
).enableRLS();

export const scheduledTasks = pgTable(
  "scheduled_tasks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    type: enums.taskType("type").notNull(),
    runAt: timestamp("run_at", { withTimezone: true }).notNull(),
    refTable: text("ref_table").notNull(),
    refId: uuid("ref_id").notNull(),
    dedupeKey: text("dedupe_key").notNull(),
    status: enums.taskStatus("status").notNull().default("pending"),
    attempts: integer("attempts").notNull().default(0),
    lastError: text("last_error"),
    lockedAt: timestamp("locked_at", { withTimezone: true }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    unique("scheduled_tasks_dedupe_key_key").on(t.dedupeKey),
    check("scheduled_tasks_check_0", sql`attempts>=0`),
    index("scheduled_tasks_due_idx")
      .on(t.status, t.runAt)
      .where(sql`status='pending'`),
  ],
).enableRLS();

export const webhookEvents = pgTable(
  "webhook_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    provider: text("provider").notNull(),
    dedupeKey: text("dedupe_key").notNull(),
    event: text("event").notNull(),
    receivedAt: timestamp("received_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    processedAt: timestamp("processed_at", { withTimezone: true }),
    status: text("status").notNull().default("received"),
    payloadHash: text("payload_hash").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [unique("webhook_events_dedupe_key_key").on(t.dedupeKey)],
).enableRLS();

export const rateLimits = pgTable(
  "rate_limits",
  {
    key: text("key").primaryKey(),
    tokens: numeric("tokens").notNull(),
    refilledAt: timestamp("refilled_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  () => [],
).enableRLS();

export const adminNotes = pgTable(
  "admin_notes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    targetTable: text("target_table").notNull(),
    targetId: uuid("target_id").notNull(),
    authorId: uuid("author_id")
      .notNull()
      .references((): AnyPgColumn => users.id, { onDelete: "restrict" }),
    body: text("body").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  () => [],
).enableRLS();

export const auditLogs = pgTable(
  "audit_logs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    actorId: uuid("actor_id")
      .notNull()
      .references((): AnyPgColumn => users.id, { onDelete: "restrict" }),
    scopes: text("scopes").array().notNull().default([]),
    action: text("action").notNull(),
    targetTable: text("target_table").notNull(),
    targetId: text("target_id").notNull(),
    before: jsonb("before"),
    after: jsonb("after"),
    reason: text("reason").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  () => [],
).enableRLS();

export const stepUpTokens = pgTable(
  "step_up_tokens",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references((): AnyPgColumn => users.id, { onDelete: "restrict" }),
    purpose: text("purpose").notNull(),
    tokenHash: text("token_hash").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    usedAt: timestamp("used_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  () => [],
).enableRLS();

export const smsLog = pgTable(
  "sms_log",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    toHash: text("to_hash").notNull(),
    template: text("template").notNull(),
    provider: text("provider").notNull(),
    status: text("status").notNull(),
    costEstimate: numeric("cost_estimate"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  () => [],
).enableRLS();

export const dataRightsRequests = pgTable(
  "data_rights_requests",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    kind: text("kind").$type<"export" | "deletion">().notNull(),
    status: text("status")
      .$type<"pending" | "ready" | "done" | "failed">()
      .notNull()
      .default("pending"),
    tokenHash: text("token_hash"),
    storagePath: text("storage_path"),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    consumedAt: timestamp("consumed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    completedAt: timestamp("completed_at", { withTimezone: true }),
  },
  (t) => [
    check(
      "data_rights_requests_kind_check",
      sql`${t.kind} in ('export','deletion')`,
    ),
    check(
      "data_rights_requests_status_check",
      sql`${t.status} in ('pending','ready','done','failed')`,
    ),
    unique("data_rights_requests_token_hash_key").on(t.tokenHash),
    index("data_rights_requests_user_created_idx").on(t.userId, t.createdAt),
  ],
).enableRLS();
