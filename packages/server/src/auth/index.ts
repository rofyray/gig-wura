export { normalizePhone } from "./phone";
export { requireAdminScope } from "./admin";
export { withAuthContext, currentAuthContext } from "./context";
export type { AuthContext } from "./context";
export {
  requireStepUp,
  issueStepUpToken,
  hasRecentOtp,
  stepUpPurposes,
} from "./stepUp";
export type { StepUpPurpose } from "./stepUp";
