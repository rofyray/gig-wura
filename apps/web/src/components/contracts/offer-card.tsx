"use client";
import { useContractActions } from "@/components/contracts/action-context";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { formatGHS } from "@gigwura/shared/money";
import { contractTermsSchema } from "@gigwura/shared/schemas/contracts";

export function OfferCard({
  offer,
  userId,
}: {
  offer: {
    id: string;
    clientId: string;
    freelancerId: string;
    createdBy: string;
    terms: unknown;
    status: string;
    expiresAt: Date | string;
    contractId: string | null;
  };
  userId: string;
}) {
  const { offerAction } = useContractActions();

  const t = useTranslations(),
    router = useRouter(),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const parsed = contractTermsSchema.safeParse(offer.terms);
  if (!parsed.success) return null;
  const terms = parsed.data;
  const creator =
    offer.createdBy === "client" ? offer.clientId : offer.freelancerId;
  async function respond(intent: "accept" | "decline" | "withdraw") {
    setBusy(true);
    setError("");
    try {
      const result = await offerAction({
        offerId: offer.id,
        intent,
        reason: "other",
      });
      if (!result.ok) setError(result.errorKey);
      else if (result.data.contractId)
        router.push(`/workroom/${result.data.contractId}`);
      else router.refresh();
    } catch {
      setError("errors.generic");
    } finally {
      setBusy(false);
    }
  }
  return (
    <article className="workroom-panel">
      <h2>{terms.title}</h2>
      <p>{terms.description}</p>
      {terms.type === "monthly" ? (
        <p>
          {t("retainer.label")}
          {" · "}
          {formatGHS(terms.monthly.amountPesewas)}
        </p>
      ) : (
        terms.milestones.map((m, i) => (
          <p className="workroom-row" key={i}>
            <span>{m.title}</span>
            <strong>{formatGHS(m.amountPesewas)}</strong>
          </p>
        ))
      )}
      <p className="workroom-meta">
        {new Intl.DateTimeFormat("en-GH", {
          dateStyle: "medium",
          timeZone: "Africa/Accra",
        }).format(new Date(offer.expiresAt))}
      </p>
      {offer.status === "sent" && new Date(offer.expiresAt) > new Date() ? (
        <>
          <p>{t("offers.received.acceptNote")}</p>
          <div className="workroom-actions">
            {userId === creator ? (
              <button disabled={busy} onClick={() => void respond("withdraw")}>
                {t("offers.withdraw")}
              </button>
            ) : (
              <>
                <button disabled={busy} onClick={() => void respond("accept")}>
                  {t("offers.received.accept")}
                </button>
                <button disabled={busy} onClick={() => void respond("decline")}>
                  {t("offers.received.decline")}
                </button>
              </>
            )}
          </div>
        </>
      ) : (
        <p>
          {t(
            `status.offer.${offer.status === "sent" ? "expired" : offer.status}`,
          )}
        </p>
      )}
      {offer.contractId && (
        <Link
          className="workroom-button"
          href={`/workroom/${offer.contractId}`}
        >
          {t("nav.workroom")}
        </Link>
      )}
      {error && (
        <p role="alert" className="workroom-error">
          {t(error)}
        </p>
      )}
    </article>
  );
}
