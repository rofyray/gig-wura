"use client";
import { SafetyNote } from "@/components/trust/SafetyNote";
import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import type { ServiceDraft } from "@gigwura/shared/schemas/marketplace";
import { fundingBreakdown } from "@gigwura/shared/fees";
import { formatGHS } from "@gigwura/shared/money";
import { AppShell } from "../AppShell";
import { Button, Sheet } from "../../ui/primitives";
import { useSaveData } from "../../hooks/useSaveData";
import { createClient } from "../../lib/supabase/browser";
import {
  usePaystackCheckout,
  type CheckoutActions,
} from "../securepay/usePaystackCheckout";
import { serviceLinks, type ActionResult } from "./types";
import "./services.css";
type PreparedOrder = {
  contractId: string;
  milestoneId: string;
  processingFeeBps: number;
  fundedDestination: string;
  total: ReturnType<typeof fundingBreakdown>;
};
type Actions = CheckoutActions & {
  order: (input: {
    serviceId: string;
    tierKey: "basic" | "standard" | "premium";
  }) => Promise<ActionResult<PreparedOrder>>;
  quote: (input: {
    serviceId: string;
  }) => Promise<ActionResult<{ id: string }>>;
};
export function PublicService({
  id,
  slug,
  draft,
  owner,
  processingFeeBps,
  noticeDays,
  autoApproveDays,
  initialTier,
  signedIn,
  actions,
  reviews,
}: {
  id: string;
  slug: string;
  draft: ServiceDraft;
  owner: {
    id: string;
    name: string;
    handle: string;
    region: string | null;
    badges: string[];
    avatarPath: string | null;
    languages: string[];
    rating: number;
    reviewCount: number;
    responseMinutes: number | null;
  };
  processingFeeBps: number;
  noticeDays: number;
  autoApproveDays: number;
  initialTier: string;
  signedIn: boolean;
  actions: Actions;
  reviews: { id: string; text: string | null; overall: number }[];
}) {
  const t = useTranslations(),
    router = useRouter(),
    saveData = useSaveData(),
    [images, setImages] = useState(false),
    [tierKey, setTierKey] = useState(initialTier),
    [checkout, setCheckout] = useState(false),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [order, setOrder] = useState<PreparedOrder | null>(null),
    payment = usePaystackCheckout(actions);
  const tier = draft.tiers.find((x) => x.key === tierKey) ?? draft.tiers[0]!,
    total =
      order?.total ?? fundingBreakdown(tier.pricePesewas, processingFeeBps),
    firstName = owner.name.split(" ")[0] ?? owner.name;
  useEffect(() => {
    if (payment.state === "funded" && order)
      router.push(order.fundedDestination);
  }, [payment.state, order, router]);
  function signIn() {
    router.push(
      `/sign-in?next=${encodeURIComponent(`/s/${slug}?tier=${tier.key}`)}`,
    );
  }
  async function prepare() {
    if (!signedIn) {
      signIn();
      return;
    }
    setBusy(true);
    setError("");
    try {
      const result = await actions.order({ serviceId: id, tierKey: tier.key });
      if (!result.ok) {
        setError(result.errorKey);
        return;
      }
      setOrder(result.data);
      setCheckout(true);
    } catch {
      setError("errors.generic");
    } finally {
      setBusy(false);
    }
  }
  async function pay() {
    if (order) await payment.start(order.milestoneId);
  }
  function selectTier(key: string) {
    if (purchaseBlocked) return;
    setTierKey(key);
    setCheckout(false);
    setOrder(null);
  }
  async function quote() {
    if (!signedIn) {
      signIn();
      return;
    }
    setBusy(true);
    try {
      const result = await actions.quote({ serviceId: id });
      if (result.ok) router.push(`/messages/${result.data.id}`);
      else setError(result.errorKey);
    } catch {
      setError("errors.generic");
    } finally {
      setBusy(false);
    }
  }
  const paying =
    busy ||
    ["initializing", "in_popup", "confirming", "still_confirming"].includes(
      payment.state,
    );
  const purchaseBlocked =
    paying || payment.state === "review" || payment.state === "funded";
  const recoveryLink = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    if (checkout && payment.state === "review") recoveryLink.current?.focus();
  }, [checkout, payment.state]);
  const reviewStatus = payment.state === "review" && (
    <div role="status" data-payment-state="review">
      <p>{t("securepay.refunded")}</p>
      <a ref={recoveryLink} className="gw-service-link" href="/wallet">
        {t("payments.title")}
      </a>
    </div>
  );
  const mediaUrl = (path: string) =>
    createClient().storage.from("service-media").getPublicUrl(path).data
      .publicUrl;
  return (
    <AppShell
      title={draft.title}
      active="explore"
      mode="client"
      links={serviceLinks}
      backHref="/browse"
      categoryId={draft.categoryId}
      categoryHeader
      actionBar={
        <div className="gw-service-actions">
          <Button
            tone="money"
            isDisabled={purchaseBlocked}
            onPress={() => {
              if (!signedIn) signIn();
              else void prepare();
            }}
          >
            {t("services.checkout.pay", {
              amount: formatGHS(total.totalCharged),
            })}
          </Button>
          <Button tone="outline" isDisabled={busy} onPress={() => void quote()}>
            {t("services.page.requestQuote")}
          </Button>
        </div>
      }
    >
      <div className="gw-service-stack">
        {error && (
          <p className="gw-error" role="alert">
            {t(error)}
          </p>
        )}
        <section className="gw-service-card">
          {saveData && !images ? (
            <Button tone="outline" onPress={() => setImages(true)}>
              {t("services.extra.loadGallery")}
            </Button>
          ) : (
            <div className="gw-service-gallery">
              {draft.gallery.map((item, i) => (
                <figure key={item.path}>
                  {item.kind === "image" ? (
                    <a
                      href={mediaUrl(item.path)}
                      target="_blank"
                      rel="noreferrer"
                    >
                      <img
                        src={mediaUrl(item.thumbPath ?? item.path)}
                        alt={`${draft.title} ${i + 1}`}
                        loading={i === 0 ? "eager" : "lazy"}
                        width={400}
                        height={300}
                      />
                    </a>
                  ) : (
                    <a
                      href={mediaUrl(item.path)}
                      target="_blank"
                      rel="noreferrer"
                    >
                      PDF {i + 1}
                    </a>
                  )}
                </figure>
              ))}
            </div>
          )}
        </section>
        <section className="gw-service-card">
          <h2>{t("services.page.compare")}</h2>
          <div
            className="gw-service-actions"
            role="tablist"
            aria-label={t("services.page.compare")}
          >
            {draft.tiers.map((item) => (
              <button
                className="gw-button"
                data-tone={tier.key === item.key ? "primary" : "outline"}
                disabled={paying}
                role="tab"
                tabIndex={tier.key === item.key ? 0 : -1}
                onKeyDown={(event) => {
                  if (
                    !["ArrowLeft", "ArrowRight", "Home", "End"].includes(
                      event.key,
                    )
                  )
                    return;
                  event.preventDefault();
                  const index = draft.tiers.findIndex(
                    (entry) => entry.key === item.key,
                  );
                  const next =
                    event.key === "Home"
                      ? 0
                      : event.key === "End"
                        ? draft.tiers.length - 1
                        : (index +
                            (event.key === "ArrowRight" ? 1 : -1) +
                            draft.tiers.length) %
                          draft.tiers.length;
                  const key = draft.tiers[next]!.key;
                  selectTier(key);
                  document.getElementById(`select-${key}`)?.focus();
                }}
                aria-selected={tier.key === item.key}
                aria-controls={`tier-${item.key}`}
                id={`select-${item.key}`}
                key={item.key}
                onClick={() => {
                  selectTier(item.key);
                }}
              >
                {item.name}
              </button>
            ))}
          </div>
          <div
            role="tabpanel"
            id={`tier-${tier.key}`}
            aria-labelledby={`select-${tier.key}`}
            className="gw-service-tier"
          >
            <h3>{tier.summary}</h3>
            <p className="gw-service-price">
              {draft.billing === "monthly"
                ? t("common.label.perMonth", {
                    amount: formatGHS(tier.pricePesewas),
                  })
                : formatGHS(tier.pricePesewas)}
            </p>
            <p>
              {t("common.label.deliveryDays", { count: tier.deliveryDays })} ·{" "}
              {t("common.label.revisions", { count: tier.revisions })}
            </p>
            <ul>
              {tier.features.map((feature, i) => (
                <li key={i}>{feature}</li>
              ))}
            </ul>
            {draft.billing === "monthly" && (
              <p>{t("services.page.monthlyNote", { noticeDays })}</p>
            )}
          </div>
        </section>
        {checkout && (
          <Sheet
            isOpen={checkout}
            onOpenChange={(open) => {
              if (!paying) setCheckout(open);
            }}
            title={t("services.checkout.title")}
            closeLabel={t("common.action.close")}
            className="gw-service-checkout"
          >
            <p>{tier.name}</p>
            <SafetyNote variant="checkout" />
            <dl>
              <dt>{t("services.checkout.price")}</dt>
              <dd>{formatGHS(total.milestone)}</dd>
              <dt>
                {t("services.checkout.processing", {
                  processingPercent:
                    (order?.processingFeeBps ?? processingFeeBps) / 100,
                })}
              </dt>
              <dd>{formatGHS(total.processingFee)}</dd>
              <dt>{t("services.checkout.total")}</dt>
              <dd>{formatGHS(total.totalCharged)}</dd>
            </dl>
            {draft.billing === "monthly" && (
              <p>{t("services.checkout.monthlyNote")}</p>
            )}
            <p>
              {t.rich("services.checkout.refundNote", {
                link: (chunks) => <a href="/legal/refunds">{chunks}</a>,
              })}
            </p>
            <p>{t("securepay.momoPinWarning")}</p>
            <Button
              tone="money"
              isDisabled={purchaseBlocked}
              onPress={() => void pay()}
            >
              {t("services.checkout.pay", {
                amount: formatGHS(total.totalCharged),
              })}
            </Button>
            <p>{t("services.checkout.methods")}</p>
            {reviewStatus}
          </Sheet>
        )}
        {[
          "confirming",
          "still_confirming",
          "initializing",
          "in_popup",
        ].includes(payment.state) && (
          <section className="gw-service-card" role="status">
            <h2>{t("securepay.confirming.title")}</h2>
            <p>
              {t(
                payment.state === "still_confirming"
                  ? "securepay.confirming.slow"
                  : "securepay.confirming.body",
              )}
            </p>
          </section>
        )}
        {!checkout && reviewStatus}
        {payment.state === "failed" && (
          <p role="alert">{t("securepay.failed.title")}</p>
        )}
        {payment.state === "cancelled" && (
          <p role="status">{t("securepay.cancelled")}</p>
        )}
        <section className="gw-service-card">
          <h2>{t("services.page.about")}</h2>
          <p style={{ whiteSpace: "pre-wrap" }}>{draft.description}</p>
        </section>
        <section className="gw-service-card">
          <h2>{t("services.page.aboutFreelancer", { firstName })}</h2>
          {owner.avatarPath && (
            <img
              src={
                createClient()
                  .storage.from("avatars")
                  .getPublicUrl(owner.avatarPath).data.publicUrl
              }
              width={64}
              height={64}
              alt=""
              loading="lazy"
            />
          )}
          <a className="gw-service-link" href={`/f/${owner.handle}`}>
            {owner.name}
          </a>
          {owner.region && <p>{t(`common.region.${owner.region}`)}</p>}
          <p>
            {owner.reviewCount
              ? t("common.label.rating", {
                  rating: owner.rating,
                  count: owner.reviewCount,
                })
              : t("common.label.noReviewsYet")}
          </p>
          {owner.responseMinutes !== null && (
            <p>
              {t("services.extra.responseTime", {
                hours: Math.max(1, Math.ceil(owner.responseMinutes / 60)),
              })}
            </p>
          )}
          {owner.languages.length > 0 && (
            <p>
              {t("profile.public.languages")}:{" "}
              {owner.languages
                .map((code) => t(`common.language.${code}`))
                .join(", ")}
            </p>
          )}
          <ul>
            {owner.badges.map((b) => (
              <li key={b}>{t(`common.badge.${b}`)}</li>
            ))}
          </ul>
        </section>
        <section className="gw-service-card">
          <h2>{t("services.extra.reviews")}</h2>
          {reviews.length ? (
            reviews.map((r) => (
              <blockquote key={r.id}>
                <p>{r.text}</p>
                <span>{r.overall}/5</span>
              </blockquote>
            ))
          ) : (
            <p>{t("common.label.noReviewsYet")}</p>
          )}
        </section>
        <section className="gw-service-card">
          <h2>{t("securepay.explainer.title")}</h2>
          <ol>
            {[1, 2, 3, 4].map((i) => (
              <li key={i}>
                {t(`securepay.explainer.step${i}`, { firstName })}
              </li>
            ))}
          </ol>
          <p>{t("securepay.explainer.autoApprove", { autoApproveDays })}</p>
        </section>
      </div>
    </AppShell>
  );
}
