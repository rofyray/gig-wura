export const errorCopyKeys = {
  REVIEW_EXISTS: "errors.review.exists",
  REPLY_EXISTS: "errors.review.replyExists",
  FUNDED_WORK_OUTSTANDING: "errors.contract.fundedWorkOutstanding",
  REVISIONS_EXHAUSTED: "errors.contract.revisionsExhausted",
  OFFER_EXPIRED: "errors.offer.expired",
  FORBIDDEN: "errors.forbidden",
  UNAUTHENTICATED: "errors.sessionExpired",
  ILLEGAL_TRANSITION: "errors.illegalTransition",
  RATE_LIMITED: "errors.rateLimited",
  SUSPENDED: "errors.suspended",
  VALIDATION: "errors.validation",
  PROPOSAL_ALLOWANCE_EXCEEDED: "errors.proposal.allowanceUsed",
  JOB_PROPOSAL_CAP_REACHED: "errors.proposal.capReached",
  MILESTONE_NOT_FUNDABLE: "errors.milestone.notFundable",
  AMOUNT_OUT_OF_RANGE: "errors.validation",
  KYC_ATTEMPTS_EXCEEDED: "errors.kyc.tooManyAttempts",
  HANDLE_TAKEN: "errors.handle.taken",
  PAYMENT_PROVIDER_DOWN: "errors.payment.providerDown",
  KYC_INVALID_CARD: "errors.kyc.invalidNumber",
  KYC_PROVIDER_UNAVAILABLE: "errors.kyc.providerDown",
  APPLICATION_VERIFY_FIRST: "errors.application.verifyFirst",
  SUBCATEGORY_RESTRICTED: "errors.service.restricted",
  PAYMENT_MISMATCH: "errors.payment.mismatch",
  DUPLICATE_PAYMENT: "errors.payment.duplicate",
  DUPLICATE_ID: "errors.kyc.duplicate",
  PAYOUT_ON_HOLD: "errors.payout.onHold",
  STEP_UP_REQUIRED: "errors.otp.required",
  BLOCKED: "errors.messages.blocked",
} as const;
export type ErrorCode = keyof typeof errorCopyKeys;
export class DomainError extends Error {
  constructor(
    readonly code: ErrorCode,
    readonly params: Readonly<Record<string, string | number>> = {},
  ) {
    super(code);
    this.name = "DomainError";
  }
}
export const errorCopyKey = (code: ErrorCode) => errorCopyKeys[code];
