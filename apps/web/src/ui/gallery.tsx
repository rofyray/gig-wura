"use client";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { Plus } from "@phosphor-icons/react/dist/csr/Plus";
import { toPesewas, formatGHS, type Pesewas } from "@gigwura/shared/money";
import { categories } from "@gigwura/shared/categories";
import {
  Button,
  Field,
  IconButton,
  Input,
  Textarea,
  OtpInput,
  Checkbox,
  RadioField,
  Switch,
  SegmentedControl,
  Chip,
  Pill,
  Select,
  Combobox,
  Tabs,
  Sheet,
  Dialog,
  Toast,
  NotificationItem,
  Skeleton,
  FileUpload,
  Meter,
  Avatar,
  Pagination,
} from "./primitives";
import { ToastProvider, useToastQueue } from "./toast";
import { MoneyInput } from "./MoneyInput";
import { Table } from "./Table";
import {
  Stamp,
  CategoryBand,
  MilestoneBar,
  MoneyCard,
  Bubble,
  SystemLine,
  MaskNotice,
  QuickChips,
  Composer,
  OfferCard,
  DeliveryCard,
  type StampTone,
  type CategoryId,
  type SegmentState,
} from "./signature";
export function UiGallery() {
  return (
    <ToastProvider>
      <Gallery />
    </ToastProvider>
  );
}
function Gallery() {
  const toastQueue = useToastQueue();
  const [stampPaid, setStampPaid] = useState(false);
  const t = useTranslations();
  const [amount, setAmount] = useState<Pesewas | null>(toPesewas("1500.25"));
  const [message, setMessage] = useState("");
  const [sent, setSent] = useState("");
  const [sheet, setSheet] = useState(false);
  const [dialog, setDialog] = useState(false);
  const [page, setPage] = useState(1);
  const [files, setFiles] = useState("");
  const [tab, setTab] = useState("basic");
  const states: SegmentState[] = [
    "released",
    "funded",
    "submitted",
    "scheduled",
    "awaiting_funding",
    "refunded",
    "in_dispute",
  ];
  const choices = [
    { id: "basic", label: t("services.editor.tier.basic") },
    { id: "standard", label: t("services.editor.tier.standard") },
    { id: "premium", label: t("services.editor.tier.premium") },
  ];
  const stampSamples: { key: string; tone: StampTone }[] = [
    { key: "status.milestone.released", tone: "green" },
    { key: "status.milestone.submitted", tone: "ochre" },
    { key: "status.milestone.refunded", tone: "charcoal" },
    { key: "status.milestone.in_dispute", tone: "red" },
    { key: "status.milestone.partially_refunded", tone: "charcoal" },
    { key: "status.payout.processing", tone: "ochre" },
    { key: "status.payout.success", tone: "green" },
    { key: "status.payout.failed", tone: "red" },
    { key: "status.payout.reversed", tone: "red" },
    { key: "status.payout.on_hold", tone: "charcoal" },
    { key: "wallet.inSecurePay.label", tone: "onDark" },
  ];
  return (
    <main className="gw-main gw-gallery">
      <h1>{t("nav.brand")} · T04 / T24</h1>
      <nav className="gw-gallery-nav" aria-label={t("nav.dashboard")}>
        {[
          { id: "landing", key: "nav.tab.home" },
          { id: "browse", key: "nav.tab.explore" },
          { id: "workroom", key: "nav.workroom" },
          { id: "pay", key: "securepay.pay.title" },
          { id: "wallet", key: "wallet.title" },
        ].map((item) => (
          <a
            key={item.id}
            className="gw-button"
            data-tone="outline"
            href={`/dev/ui/screens/${item.id}`}
          >
            {t(item.key)}
          </a>
        ))}
      </nav>
      <div className="gw-gallery-grid">
        <section className="gw-gallery-section">
          <h2>{t("common.action.continue")}</h2>
          {(
            [
              "primary",
              "money",
              "outline",
              "ghost",
              "danger",
              "onDark",
            ] as const
          ).map((tone) => (
            <div
              key={tone}
              className={tone === "onDark" ? "gw-dark-sample" : ""}
            >
              <Button tone={tone}>
                {t(
                  tone === "money" || tone === "onDark"
                    ? "securepay.pay.cta"
                    : tone === "danger"
                      ? "common.action.delete"
                      : "common.action.continue",
                  { amount: formatGHS(toPesewas("1500")) },
                )}
              </Button>
            </div>
          ))}
          <Button isDisabled>{t("common.label.saving")}</Button>
          <IconButton aria-label={t("wallet.methods.add")}>
            <Plus aria-hidden size={20} />
          </IconButton>
        </section>
        <section className="gw-gallery-section">
          <h2>{t("onboarding.client.name")}</h2>
          <Input
            label={t("concierge.name")}
            hint={t("common.label.required")}
          />
          <Input label={t("concierge.email")} error={t("errors.validation")} />
          <Input label={t("concierge.phone")} isDisabled />
          <Field
            id="demo-reference"
            label={t("offers.new.titleLabel")}
            hint={t("common.label.required")}
            error={t("errors.validation")}
          >
            {(fieldProps) => <input {...fieldProps} className="gw-input" />}
          </Field>
          <Textarea
            label={t("delivery.submit.message")}
            hint={t("delivery.submit.messageHint")}
          />
          <OtpInput
            label={t("wallet.withdraw.otp", { phone: "+233*****4567" })}
          />
          <MoneyInput
            label={t("services.editor.tier.price")}
            value={amount}
            onChange={setAmount}
          />
          <output data-testid="money-pesewas" aria-live="polite">
            {amount === null ? "—" : amount}
          </output>
        </section>
        <section className="gw-gallery-section">
          <h2>{t("discover.filters.title")}</h2>
          <Select
            label={t("discover.filters.region")}
            options={[
              { id: "accra", label: t("common.region.greater-accra") },
              { id: "ashanti", label: t("common.region.ashanti") },
            ]}
          />
          <Combobox
            label={t("discover.filters.language")}
            options={[
              { id: "en", label: t("common.language.en") },
              { id: "tw", label: t("common.language.tw") },
            ]}
          />
          <Checkbox>{t("common.label.required")}</Checkbox>
          <Checkbox defaultSelected>{t("common.label.verified")}</Checkbox>
          <RadioField
            label={t("wallet.methods.type")}
            options={[
              { id: "momo", label: t("common.payoutType.mobile_money") },
              { id: "bank", label: t("common.payoutType.bank") },
            ]}
          />
          <Switch>{t("wallet.autoPayout")}</Switch>
          <Switch defaultSelected>{t("wallet.autoPayout")}</Switch>
          <SegmentedControl
            label={t("services.editor.tiers.title")}
            options={choices}
            value={tab}
            onChange={setTab}
          />
          <div className="gw-actions">
            <Chip>{t("common.badge.icag_member")}</Chip>
            <Chip selected>{t("common.badge.verified_id")}</Chip>
          </div>
          <Pill>{t("status.application.submitted")}</Pill>
        </section>
        <section className="gw-gallery-section">
          <h2>{t("wallet.history.label")}</h2>
          <div className="gw-stamp-grid">
            {stampSamples.map((item) => (
              <span
                key={item.key}
                className={item.tone === "onDark" ? "gw-dark-sample" : ""}
              >
                <Stamp
                  label={t(item.key)}
                  ariaLabel={t(
                    item.key.startsWith("status.payout")
                      ? "status.a11y.payout"
                      : "status.a11y.milestone",
                    { status: t(item.key) },
                  )}
                  tone={item.tone}
                />
              </span>
            ))}
          </div>
          {(Object.keys(categories) as CategoryId[]).map((id) => (
            <div key={id} className="gw-stack">
              <CategoryBand categoryId={id} variant="header">
                {t(categories[id].nameKey)}
              </CategoryBand>
              <CategoryBand categoryId={id} />
              <div className="gw-person-row">
                <CategoryBand categoryId={id} variant="square" />
                {t(categories[id].nameKey)}
              </div>
            </div>
          ))}
          <MilestoneBar
            states={states}
            summary={states
              .map((state) => t(`status.milestone.${state}`))
              .join(" · ")}
          />
          <MilestoneBar
            states={[...states, ...states]}
            summary={t("services.editor.billing.monthly.label")}
            retainer
          />
        </section>
        <section className="gw-gallery-section">
          <h2>{t("wallet.available.label")}</h2>
          <MoneyCard
            label={t("wallet.available.label")}
            amount={toPesewas("1500")}
            subline={t("wallet.available.hint")}
            stamp={
              <Stamp
                label={t("status.milestone.released")}
                ariaLabel={t("status.a11y.milestone", {
                  status: t("status.milestone.released"),
                })}
                tone="onDark"
              />
            }
          />
          <MoneyCard
            label={t("securepay.confirming.title")}
            amount={toPesewas("1529.25")}
            subline={t("securepay.confirming.body")}
            confirming
          />
          <MoneyCard
            label={t("wallet.available.label")}
            amount={toPesewas("0")}
            hero
          />
          <Skeleton label={t("common.label.loading")} />
        </section>
        <section className="gw-gallery-section">
          <h2>{t("nav.messages")}</h2>
          <SystemLine>{t("common.label.today")}</SystemLine>
          <Bubble sender="Efua Mensah">{t("concierge.chat.greeting")}</Bubble>
          <Bubble self>{t("concierge.chat.chip.monthlyBooks")}</Bubble>
          <MaskNotice>{t("messages.masked")}</MaskNotice>
          <QuickChips
            items={[
              {
                id: "books",
                label: t("concierge.chat.chip.monthlyBooks"),
                categoryId: "accounting-finance",
              },
              {
                id: "orders",
                label: t("concierge.chat.chip.whatsappOrders"),
                categoryId: "admin-va",
              },
            ]}
            onSelect={setMessage}
          />
          <Composer
            label={t("common.action.message")}
            placeholder={t("messages.input.placeholder")}
            value={message}
            onChange={setMessage}
            onSend={() => {
              setSent(message);
              setMessage("");
            }}
            sendLabel={t("common.action.send")}
          />
          {sent && <Bubble self>{sent}</Bubble>}
        </section>
        <section className="gw-gallery-section">
          <h2>{t("workroom.tabs.deliveries")}</h2>
          <DeliveryCard
            fileName="October-books.pdf"
            fileSummary={t("workroom.tabs.files")}
            label={t("contracts.summary.inSecurePay")}
            amount={toPesewas("1500")}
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
          <OfferCard
            title={t("offers.received.title", { name: "Efua" })}
            summary={t("offers.received.acceptNoteClient")}
            states={["scheduled", "scheduled"]}
            milestoneSummary={t("offers.new.milestones")}
            acceptLabel={t("offers.received.accept")}
            declineLabel={t("offers.received.decline")}
            onAccept={() => setSheet(true)}
            onDecline={() => setDialog(true)}
          />
        </section>
        <section className="gw-gallery-section">
          <h2>{t("nav.notifications")}</h2>
          <Tabs
            label={t("nav.workroom")}
            items={[
              {
                id: "files",
                label: t("workroom.tabs.files"),
                content: t("workroom.files.empty"),
              },
              {
                id: "activity",
                label: t("workroom.tabs.activity"),
                content: t("workroom.activity.empty"),
              },
            ]}
          />
          <Button onPress={() => setSheet(true)}>
            {t("securepay.pay.title")}
          </Button>
          <Button tone="danger" onPress={() => setDialog(true)}>
            {t("common.action.delete")}
          </Button>
          <Toast>{t("common.label.saved")}</Toast>
          <div data-testid="toast-demo" className="gw-actions">
            <Button
              onPress={() => toastQueue.add({ title: t("common.label.saved") })}
            >
              {t("common.action.save")}
            </Button>
            <Button tone="outline" onPress={() => toastQueue.clear()}>
              {t("discover.filters.clear")}
            </Button>
          </div>
          <div data-testid="animated-stamp" className="gw-stack">
            <Stamp
              label={t(
                stampPaid
                  ? "status.milestone.released"
                  : "status.milestone.submitted",
              )}
              ariaLabel={t("status.a11y.milestone", {
                status: t(
                  stampPaid
                    ? "status.milestone.released"
                    : "status.milestone.submitted",
                ),
              })}
              tone={stampPaid ? "green" : "ochre"}
            />
            <Button onPress={() => setStampPaid((current) => !current)}>
              {t("common.action.confirm")}
            </Button>
          </div>
          <NotificationItem
            title={t("securepay.funded.title")}
            description={t("securepay.funded.body", {
              amount: formatGHS(toPesewas("1500")),
              firstName: "Efua",
            })}
            unread
          />
          <Meter
            label={t("services.editor.tier.delivery")}
            value={12}
            maxValue={30}
          />
          <Avatar name="Efua Mensah" />
          <FileUpload
            label={t("common.action.upload")}
            onSelect={(fileList) =>
              setFiles(
                Array.from(fileList ?? [])
                  .map((file) => file.name)
                  .join(", "),
              )
            }
          />
          {files && <p>{files}</p>}
        </section>
        <section className="gw-gallery-section">
          <h2>{t("nav.contracts")}</h2>
          <Table
            caption={t("contracts.list.title")}
            columns={[
              { accessorKey: "title", header: t("offers.new.titleLabel") },
              { accessorKey: "amount", header: t("contracts.summary.value") },
            ]}
            data={[
              { title: "October books", amount: formatGHS(toPesewas("1500")) },
              { title: "November books", amount: formatGHS(toPesewas("1500")) },
            ]}
          />
          <Pagination
            page={page}
            pages={3}
            label={t("contracts.list.title")}
            previousLabel={t("common.action.back")}
            nextLabel={t("common.action.continue")}
            onChange={setPage}
          />
        </section>
      </div>
      <Sheet
        title={t("securepay.pay.title")}
        closeLabel={t("common.action.close")}
        isOpen={sheet}
        onOpenChange={setSheet}
      >
        <MoneyCard
          label={t("securepay.pay.breakdown.total")}
          amount={toPesewas("1529.25")}
        />
        <Button tone="money" onPress={() => setSheet(false)}>
          {t("securepay.pay.cta", { amount: formatGHS(toPesewas("1529.25")) })}
        </Button>
      </Sheet>
      <Dialog
        title={t("contracts.end.title")}
        closeLabel={t("common.action.close")}
        isOpen={dialog}
        onOpenChange={setDialog}
      >
        <p>{t("contracts.end.body")}</p>
        <Button tone="outline" onPress={() => setDialog(false)}>
          {t("common.action.cancel")}
        </Button>
        <Button tone="danger" onPress={() => setDialog(false)}>
          {t("contracts.end.cta")}
        </Button>
      </Dialog>
    </main>
  );
}
