import "server-only";

export type SupportContext = { contractId?: string; reference?: string };
export type SupportTranslator = (
  key: "support.whatsappPrefill" | "support.whatsappReference",
  params?: { reference: string },
) => string;
const uuid = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const contractPattern = new RegExp(`^${uuid}$`, "i");
// Only identifiers emitted by our contract, payment, payout and receipt services.
const referencePattern = new RegExp(
  `^(?:${uuid}|gw-ms-${uuid}-[1-9][0-9]{0,8}|gw-po-${uuid}|GW-[0-9]{4}-[0-9]{6,12})$`,
  "i",
);

export function supportWhatsAppHref(
  context: SupportContext,
  options: {
    translate: SupportTranslator;
    number?: string;
  },
): string | null {
  const number = options.number ?? process.env.SUPPORT_WHATSAPP_NUMBER;
  if (!number || !/^\+?[1-9][0-9]{7,14}$/.test(number)) return null;
  const reference =
    context.contractId && contractPattern.test(context.contractId)
      ? context.contractId
      : context.reference && referencePattern.test(context.reference)
        ? context.reference
        : undefined;
  const text =
    options.translate("support.whatsappPrefill") +
    (reference
      ? ` ${options.translate("support.whatsappReference", { reference })}`
      : "");
  return `https://wa.me/${number.replace(/^\+/, "")}?text=${encodeURIComponent(text)}`;
}
