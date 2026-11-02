import "server-only";
import { DomainError } from "@gigwura/shared/errors";
import { hashIdentifier } from "../crypto";

export function normaliseGhanaCard(input: string): string {
  const compact = input.trim().toUpperCase().replace(/[ -]/g, "");
  if (!/^GHA\d{10}$/.test(compact)) throw new DomainError("KYC_INVALID_CARD");
  return `${compact.slice(0, 3)}-${compact.slice(3, 12)}-${compact.slice(12)}`;
}
export function maskGhanaCard(input: string): string {
  const value = normaliseGhanaCard(input);
  return `GHA-*******${value.slice(11)}`;
}
export function hashGhanaCard(input: string, pepper?: string): string {
  return hashIdentifier(normaliseGhanaCard(input).replaceAll("-", ""), pepper);
}
