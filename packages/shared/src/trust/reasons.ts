export const requestReasons = [
  "not_delivered",
  "not_as_agreed",
  "no_response",
  "changed_plans",
  "mutual",
  "other",
] as const;
export const reportReasons = [
  "scam",
  "off_platform_payment",
  "harassment",
  "fake_profile",
  "inappropriate_content",
  "copyright",
  "other",
] as const;
export const moderationReasons = [
  "academic_cheating",
  "fake_reviews_or_followers",
  "account_selling",
  "adult_content",
  "mlm",
  "pay_to_apply",
  "illegal",
  ...reportReasons,
] as const;
export const suspensionReasons = moderationReasons;
