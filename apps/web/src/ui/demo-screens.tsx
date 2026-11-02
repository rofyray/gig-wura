"use client";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { Bank } from "@phosphor-icons/react/dist/csr/Bank";
import { DeviceMobile } from "@phosphor-icons/react/dist/csr/DeviceMobile";
import { ShieldCheck } from "@phosphor-icons/react/dist/csr/ShieldCheck";
import { Star } from "@phosphor-icons/react/dist/csr/Star";
import { X } from "@phosphor-icons/react/dist/csr/X";
import { toPesewas, formatGHS } from "@gigwura/shared/money";
import { categories } from "@gigwura/shared/categories";
import { AppShell, Brand, type ShellTab } from "../components/AppShell";
import {
  Button,
  Avatar,
  Pill,
  Switch,
  Chip,
  SegmentedControl,
  Input,
  Sheet,
  Textarea,
  Toast,
} from "./primitives";
import {
  Bubble,
  Composer,
  QuickChips,
  CategoryBand,
  MoneyCard,
  Stamp,
  SystemLine,
  MilestoneBar,
  MaskNotice,
  ActionBar,
  DeliveryCard,
  type CategoryId,
} from "./signature";
export type ScreenName = "landing" | "browse" | "workroom" | "pay" | "wallet";
const root = "/dev/ui/screens/";
const links: Record<ShellTab, string> = {
  home: root + "landing",
  explore: root + "browse",
  jobs: root + "browse",
  messages: root + "workroom",
  contracts: root + "workroom",
  wallet: root + "wallet",
  account: "/dev/ui",
};
// These are fictional sample records, not interface copy or live accounts.
const samples = [
  {
    name: "Efua Mensah",
    title: "Monthly bookkeeping for small shops, up to 100 transactions",
    amount: 120000,
    rating: 4.9,
    count: 23,
    region: "greater-accra",
    badge: "icag_member",
    monthly: true,
  },
  {
    name: "Kwabena Asante",
    title: "VAT and E-VAT setup, with your first return filed",
    amount: 85000,
    rating: 5,
    count: 9,
    region: "ashanti",
    badge: "acca",
    monthly: false,
  },
  {
    name: "Abena Boateng",
    title: "Payroll with SSNIT and PAYE for up to 10 staff",
    amount: 60000,
    rating: 0,
    count: 0,
    region: "central",
    badge: null,
    monthly: true,
  },
];
const contractTitle = "Monthly bookkeeping";
const p = (amount: number) => toPesewas((amount / 100).toFixed(2));
function Landing() {
  const t = useTranslations();
  const [message, setMessage] = useState("");
  const [sent, setSent] = useState("");
  const chips = [
    {
      id: "books",
      label: t("concierge.chat.chip.monthlyBooks"),
      categoryId: "accounting-finance" as const,
    },
    {
      id: "instagram",
      label: t("concierge.chat.chip.instagram"),
      categoryId: "digital-marketing" as const,
    },
    {
      id: "orders",
      label: t("concierge.chat.chip.whatsappOrders"),
      categoryId: "admin-va" as const,
    },
    {
      id: "vat",
      label: t("concierge.chat.chip.vat"),
      categoryId: "accounting-finance" as const,
    },
  ];
  return (
    <main className="gw-main gw-landing">
      <div className="gw-flag" aria-hidden>
        <i />
        <i />
        <i />
        <i />
      </div>
      <header className="gw-landing-header">
        <a href="/dev/ui">
          <Brand />
        </a>
        <a className="gw-text-link" href="/dev/ui">
          {t("common.action.signIn")}
        </a>
      </header>
      <div className="gw-landing-body">
        <section className="gw-hero gw-stack">
          <p className="gw-eyebrow">{t("landing.hero.eyebrow")}</p>
          <h1>{t("landing.hero.title")}</h1>
          <p>{t("landing.hero.body")}</p>
        </section>
        <section className="gw-card gw-concierge gw-stack">
          <Bubble sender={t("nav.brand")}>
            {t("concierge.chat.greeting")}
          </Bubble>
          <QuickChips items={chips} onSelect={setMessage} />
          {sent && <Bubble self>{sent}</Bubble>}
          <Composer
            label={t("concierge.need")}
            placeholder={t("concierge.chat.placeholder")}
            value={message}
            onChange={setMessage}
            onSend={() => {
              setSent(message);
              setMessage("");
            }}
            sendLabel={t("concierge.chat.send")}
          />
        </section>
        <div className="gw-actions gw-landing-ctas">
          <a className="gw-button" data-tone="primary" href={root + "browse"}>
            {t("landing.hero.ctaClient")}
          </a>
          <a className="gw-button" data-tone="outline" href={root + "wallet"}>
            {t("landing.hero.ctaFreelancer")}
          </a>
        </div>
        <section className="gw-stack gw-landing-section">
          <h2>{t("landing.categories.title")}</h2>
          <div className="gw-category-grid">
            {(Object.keys(categories) as CategoryId[]).map((id) => (
              <a href={root + "browse"} className="gw-category-tile" key={id}>
                <CategoryBand categoryId={id} />
                <span>{t(categories[id].nameKey)}</span>
              </a>
            ))}
          </div>
        </section>
        <section className="gw-stack gw-landing-section">
          <h2>{t("landing.how.title")}</h2>
          <Bubble sender={t("landing.how.step1.title")}>
            {t("landing.how.step1.body")}
          </Bubble>
          <Bubble self>{t("landing.how.step2.body")}</Bubble>
          <MoneyCard
            label={t("wallet.inSecurePay.label")}
            amount={p(150000)}
            subline={t("landing.how.step3.title")}
            stamp={
              <Stamp
                label={t("wallet.inSecurePay.label")}
                ariaLabel={t("status.a11y.milestone", {
                  status: t("wallet.inSecurePay.label"),
                })}
                tone="onDark"
              />
            }
          />
        </section>
        <section className="gw-card gw-trust">
          <ShieldCheck size={24} className="gw-verified" aria-hidden />
          <p>{t("landing.hero.trustLine")}</p>
        </section>
        <section className="gw-stack gw-landing-section">
          <h2>{t("landing.faq.title")}</h2>
          {[1, 2, 3, 4].map((n) => (
            <details key={n} className="gw-faq">
              <summary>{t(`landing.faq.q${n}`)}</summary>
              <p>
                {t(`landing.faq.a${n}`, {
                  processingPercent: 1.95,
                  feePercent: 10,
                })}
              </p>
            </details>
          ))}
        </section>
        <footer className="gw-footer">
          <p>{t("landing.footer.tagline")}</p>
          <p>{t("landing.footer.copyright", { year: 2026 })}</p>
        </footer>
      </div>
    </main>
  );
}
function Browse() {
  const t = useTranslations();
  const [tab, setTab] = useState("services");
  const [query, setQuery] = useState("");
  const [monthly, setMonthly] = useState(false);
  const [credential, setCredential] = useState(false);
  const results = samples.filter(
    (sample) =>
      (!monthly || sample.monthly) &&
      (!credential || sample.badge === "icag_member") &&
      `${sample.name} ${sample.title}`
        .toLowerCase()
        .includes(query.toLowerCase()),
  );
  return (
    <AppShell
      title={t("landing.categories.accounting.title")}
      links={links}
      active="explore"
      backHref={root + "landing"}
      className="gw-browse"
      categoryId="accounting-finance"
      categoryHeader
    >
      <CategoryBand categoryId="accounting-finance" variant="header">
        <Input
          label={t("discover.search.placeholder")}
          value={query}
          onChange={setQuery}
        />
      </CategoryBand>
      <div className="gw-screen-content gw-stack">
        <SegmentedControl
          label={t("discover.browse.title")}
          value={tab}
          onChange={setTab}
          options={[
            { id: "services", label: t("services.editor.tiers.title") },
            { id: "freelancers", label: t("discover.browse.freelancers") },
          ]}
        />
        <div className="gw-filter-row">
          <Chip selected>{t("common.badge.verified_id")}</Chip>
          <Chip
            selected={credential}
            onPress={() => setCredential((current) => !current)}
          >
            {t("common.badge.icag_member")}
          </Chip>
          <Chip
            selected={monthly}
            onPress={() => setMonthly((current) => !current)}
          >
            {t("services.editor.billing.monthly.label")}
          </Chip>
        </div>
        <div className="gw-service-grid">
          {results.map((sample) => (
            <a
              key={sample.name}
              href={root + "workroom"}
              className="gw-service-card"
            >
              <CategoryBand categoryId="accounting-finance" />
              <div className="gw-service-content gw-stack">
                <div className="gw-person-row">
                  <Avatar name={sample.name} />
                  <span className="gw-strong">{sample.name}</span>
                  <ShieldCheck
                    aria-label={t("common.badge.verified_id")}
                    className="gw-verified"
                    size={20}
                  />
                </div>
                {sample.badge && (
                  <Pill>{t(`common.badge.${sample.badge}`)}</Pill>
                )}
                <h2>{tab === "services" ? sample.title : sample.name}</h2>
                <div className="gw-service-meta">
                  <span>
                    <Star size={14} aria-hidden />
                    {sample.count
                      ? t("common.label.rating", {
                          rating: sample.rating,
                          count: sample.count,
                        })
                      : t("common.label.noReviewsYet")}
                  </span>
                  <span>{t(`common.region.${sample.region}`)}</span>
                </div>
                <p className="gw-service-price">
                  {sample.monthly
                    ? t("common.label.perMonth", {
                        amount: formatGHS(p(sample.amount)),
                      })
                    : t("common.label.from", {
                        amount: formatGHS(p(sample.amount)),
                      })}
                </p>
              </div>
            </a>
          ))}
        </div>
        {results.length === 0 && <Bubble>{t("discover.empty.body")}</Bubble>}
      </div>
    </AppShell>
  );
}
function Workroom() {
  const t = useTranslations();
  const [message, setMessage] = useState("");
  const [sent, setSent] = useState<string[]>([]);
  const [details, setDetails] = useState(false);
  const [changes, setChanges] = useState(false);
  const [revision, setRevision] = useState("");
  const [status, setStatus] = useState("");
  const summary = [
    t("status.milestone.released"),
    t("status.milestone.submitted"),
    t("status.milestone.scheduled"),
  ]
    .map((label) => `1 ${label}`)
    .join(" · ");
  const contractSummary = (
    <div className="gw-stack">
      <h2>{t("nav.contracts")}</h2>
      <MilestoneBar
        states={["released", "submitted", "scheduled"]}
        summary={summary}
      />
      <MoneyCard
        label={t("contracts.summary.inSecurePay")}
        amount={p(150000)}
      />
      <a className="gw-button" data-tone="outline" href={root + "pay"}>
        {t("workroom.milestone.payNow")}
      </a>
    </div>
  );
  return (
    <AppShell
      title="Efua Mensah"
      subtitle={contractTitle}
      active="messages"
      links={links}
      categoryId="accounting-finance"
      backHref={root + "browse"}
      headerAction={
        <Button tone="ghost" onPress={() => setDetails(true)}>
          {t("nav.contracts")}
        </Button>
      }
      aside={contractSummary}
      actionBar={
        <ActionBar
          actions={
            <>
              <Button tone="outline" onPress={() => setChanges(true)}>
                {t("delivery.review.requestChanges")}
              </Button>
              <Button
                tone="money"
                onPress={() =>
                  setStatus(
                    t("delivery.review.approveConfirm", {
                      amount: formatGHS(p(150000)),
                      name: "Efua",
                    }),
                  )
                }
              >
                {t("delivery.review.approve", { amount: formatGHS(p(150000)) })}
              </Button>
            </>
          }
        >
          <Composer
            label={t("common.action.message")}
            placeholder={t("messages.input.placeholder")}
            value={message}
            onChange={setMessage}
            onSend={() => {
              setSent((current) => [...current, message]);
              setMessage("");
            }}
            sendLabel={t("common.action.send")}
          />
        </ActionBar>
      }
    >
      <div className="gw-workroom-progress">
        <MilestoneBar
          states={["released", "submitted", "scheduled"]}
          summary={summary}
        />
      </div>
      <div className="gw-thread">
        <SystemLine>
          {new Intl.DateTimeFormat("en-GH", {
            day: "numeric",
            month: "short",
            year: "numeric",
            timeZone: "Africa/Accra",
          }).format(new Date("2026-11-12T12:00:00Z"))}
        </SystemLine>
        <Bubble>
          {t("delivery.review.title", { name: "Efua", title: "October books" })}
        </Bubble>
        <DeliveryCard
          fileName="October-books.pdf"
          fileSummary={t("workroom.tabs.files")}
          label="October books"
          amount={p(150000)}
          subline={t("delivery.countdown", { date: "15 Nov 2026" })}
          stamp={
            <Stamp
              label={t("status.milestone.submitted")}
              ariaLabel={t("status.a11y.milestone", {
                status: t("status.milestone.submitted"),
              })}
              tone="onDark"
            />
          }
        />
        <MaskNotice>{t("messages.masked")}</MaskNotice>
        {sent.map((body, index) => (
          <Bubble key={index} self>
            {body}
          </Bubble>
        ))}
        {status && <Toast>{status}</Toast>}
      </div>
      <Sheet
        title={t("nav.contracts")}
        closeLabel={t("common.action.close")}
        isOpen={details}
        onOpenChange={setDetails}
      >
        {contractSummary}
      </Sheet>
      <Sheet
        title={t("delivery.review.changesTitle")}
        closeLabel={t("common.action.close")}
        isOpen={changes}
        onOpenChange={setChanges}
      >
        <Textarea
          label={t("delivery.review.changesTitle")}
          hint={t("delivery.review.changesHint")}
          value={revision}
          onChange={setRevision}
        />
        <Button
          isDisabled={!revision.trim()}
          onPress={() => {
            setSent((current) => [...current, revision]);
            setRevision("");
            setChanges(false);
          }}
        >
          {t("delivery.review.sendChanges")}
        </Button>
      </Sheet>
    </AppShell>
  );
}
function Pay() {
  const t = useTranslations();
  const [confirming, setConfirming] = useState(false);
  return (
    <main className="gw-main gw-pay-stage">
      <section className="gw-pay-sheet gw-stack">
        <div className="gw-sheet-handle" aria-hidden />
        <div className="gw-row">
          <div>
            <h1>{t("securepay.pay.title")}</h1>
            <p className="gw-hint">{contractTitle} · Efua Mensah</p>
          </div>
          <a
            className="gw-icon-button"
            href={root + "workroom"}
            aria-label={t("common.action.close")}
          >
            <X aria-hidden size={20} />
          </a>
        </div>
        <div className="gw-receipt">
          <CategoryBand categoryId="accounting-finance" />
          <dl>
            <div>
              <dt>
                {t("securepay.pay.breakdown.milestone", {
                  title: "November books",
                })}
              </dt>
              <dd>{formatGHS(p(150000))}</dd>
            </div>
            <div>
              <dt>
                {t("securepay.pay.breakdown.processing", {
                  processingPercent: 1.95,
                })}
              </dt>
              <dd>{formatGHS(p(2925))}</dd>
            </div>
            <div className="gw-receipt-total">
              <dt>{t("securepay.pay.breakdown.total")}</dt>
              <dd>{formatGHS(p(152925))}</dd>
            </div>
          </dl>
        </div>
        <ol className="gw-pay-steps">
          {[
            t("securepay.explainer.step1"),
            t("securepay.explainer.step2", { firstName: "Efua" }),
            t("securepay.explainer.step4", { firstName: "Efua" }),
          ].map((line, index) => (
            <li key={line}>
              <span aria-hidden>{index + 1}</span>
              {line}
            </li>
          ))}
        </ol>
        <p className="gw-pin-warning">
          <DeviceMobile size={24} aria-hidden />
          {t("securepay.momoPinWarning")}
        </p>
        {confirming ? (
          <MoneyCard
            label={t("securepay.confirming.title")}
            amount={p(152925)}
            subline={t("securepay.confirming.body")}
            confirming
          />
        ) : (
          <Button
            tone="money"
            className="gw-pay-button"
            onPress={() => setConfirming(true)}
          >
            {t("securepay.pay.cta", { amount: formatGHS(p(152925)) })}
          </Button>
        )}
        <p className="gw-hint gw-center">{t("securepay.badge")}</p>
      </section>
    </main>
  );
}
function WalletScreen() {
  const t = useTranslations();
  const [methods, setMethods] = useState(false);
  const [withdraw, setWithdraw] = useState(false);
  return (
    <AppShell
      title={t("wallet.title")}
      mode="freelancer"
      active="wallet"
      links={links}
      headerAction={
        <Button tone="ghost" onPress={() => setMethods(true)}>
          {t("wallet.methods.title")}
        </Button>
      }
    >
      <div className="gw-screen-content gw-wallet gw-stack">
        <MoneyCard
          label={t("wallet.available.label")}
          amount={p(135000)}
          subline={t("wallet.available.hint")}
          hero
        >
          <Button tone="onDark" onPress={() => setWithdraw(true)}>
            {t("wallet.withdraw.cta", { amount: formatGHS(p(135000)) })}
          </Button>
          <p className="gw-money-subline">
            {t("common.network.MTN")} · 024 *** 4567
          </p>
        </MoneyCard>
        <div className="gw-wallet-balances">
          <div className="gw-wallet-strip" aria-hidden>
            <i />
            <i />
            <i />
          </div>
          <div className="gw-balance-grid">
            <section className="gw-card">
              <h2>{t("wallet.inSecurePay.label")}</h2>
              <p className="gw-balance-amount">{formatGHS(p(225000))}</p>
              <p className="gw-hint">{t("wallet.inSecurePay.hint")}</p>
            </section>
            <section className="gw-card">
              <h2>{t("wallet.clearing.label")}</h2>
              <p className="gw-balance-amount">{formatGHS(p(90000))}</p>
              <p className="gw-hint">
                {t("wallet.clearing.hint", { clearanceDays: 3 })}
              </p>
            </section>
          </div>
        </div>
        <section className="gw-stack">
          <h2>{t("wallet.history.label")}</h2>
          {[
            {
              amount: 135000,
              date: "29 Oct 2026",
              status: "success",
              bank: false,
            },
            {
              amount: 300000,
              date: "14 Oct 2026",
              status: "success",
              bank: false,
            },
            {
              amount: 459000,
              date: "12 Nov 2026",
              status: "processing",
              bank: true,
            },
          ].map((row) => (
            <article className="gw-payout" key={row.amount}>
              <span className="gw-payout-icon">
                {row.bank ? (
                  <Bank aria-hidden size={24} />
                ) : (
                  <DeviceMobile aria-hidden size={24} />
                )}
              </span>
              <div>
                <p className="gw-strong">{formatGHS(p(row.amount))}</p>
                <p className="gw-hint">
                  {row.bank ? "Ecobank *** 2210" : "024 *** 4567"} · {row.date}
                </p>
              </div>
              <Stamp
                label={t(`status.payout.${row.status}`)}
                ariaLabel={t("status.a11y.payout", {
                  status: t(`status.payout.${row.status}`),
                })}
                tone={row.status === "success" ? "green" : "ochre"}
                size="sm"
              />
            </article>
          ))}
        </section>
        <div className="gw-card">
          <Switch defaultSelected>{t("wallet.autoPayout")}</Switch>
        </div>
      </div>
      <Sheet
        title={t("wallet.methods.title")}
        closeLabel={t("common.action.close")}
        isOpen={methods}
        onOpenChange={setMethods}
      >
        <p>{t("common.network.MTN")} · 024 *** 4567</p>
        <Pill>{t("wallet.methods.default")}</Pill>
      </Sheet>
      <Sheet
        title={t("wallet.withdraw.title", { method: t("common.network.MTN") })}
        closeLabel={t("common.action.close")}
        isOpen={withdraw}
        onOpenChange={setWithdraw}
      >
        <MoneyCard
          label={t("wallet.available.label")}
          amount={p(135000)}
          subline={t("wallet.withdraw.body")}
        />
        <Button onPress={() => setWithdraw(false)}>
          {t("common.action.close")}
        </Button>
      </Sheet>
    </AppShell>
  );
}
export function DemoScreen({ screen }: { screen: ScreenName }) {
  switch (screen) {
    case "landing":
      return <Landing />;
    case "browse":
      return <Browse />;
    case "workroom":
      return <Workroom />;
    case "pay":
      return <Pay />;
    case "wallet":
      return <WalletScreen />;
  }
}
