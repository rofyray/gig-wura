import { DomainError } from "@gigwura/shared/errors";
export function normalizePhone(input: string): string {
  const compact = input.trim().replace(/[\s()-]/g, "");
  const national = compact.replace(/^(?:\+?233|0)/, "");
  if (!/^[235]\d{8}$/.test(national)) throw new DomainError("VALIDATION");
  return `+233${national}`;
}
