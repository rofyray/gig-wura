import { z } from "zod";
const positive = z.number().int().positive().max(2147483647);
const count = z.number().int().nonnegative().max(2147483647);
export const platformConfigSchema = z.strictObject({
  platformFeeBps: z.number().int().min(0).max(3000),
  processingFeeBps: z.number().int().min(0).max(3000),
  timers: z.strictObject({
    auto_approve_days: positive,
    clearance_days: positive,
    response_window_days: positive,
    review_window_days: positive,
    requirements_deadline_days: positive,
    retainer_notice_days: positive,
    offer_expiry_days: positive,
    job_stale_days: positive,
    application_target_hours: positive,
    dispute_decision_target_days: positive,
    funding_pending_verify_minutes: positive,
  }),
  limits: z
    .strictObject({
      proposal_monthly_allowance: count,
      proposal_cap_per_job: count,
      max_published_services: count,
      max_portfolio_items: count.max(12),
      momo_single_payout_max_pesewas: positive,
      transfer_min_pesewas: positive,
      transfer_max_pesewas: positive,
      min_milestone_pesewas: positive,
      max_milestone_pesewas: positive,
      sms_daily_cap: count,
      messages_per_minute: count.default(30),
      messages_per_day: count.default(500),
      proposals_per_day: count.default(20),
      offers_per_day: count.default(20),
      reports_per_day: count.default(10),
      reviews_per_day: count.default(10),
      disputes_per_day: count.default(3),
    })
    .refine(
      (v) =>
        v.transfer_min_pesewas <= v.transfer_max_pesewas &&
        v.min_milestone_pesewas <= v.max_milestone_pesewas &&
        v.momo_single_payout_max_pesewas <= v.transfer_max_pesewas,
      "Invalid amount limits",
    ),
  flags: z.strictObject({
    kyc_required_for_approval: z.boolean(),
    auto_payout_enabled: z.boolean(),
    concierge_enabled: z.boolean(),
    maintenance_banner: z.string().trim().min(1).max(500).nullable(),
  }),
});
export type PlatformConfigInput = z.infer<typeof platformConfigSchema>;
