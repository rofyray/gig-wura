"use client";
import {
  type ReactNode,
  type FormEvent,
  useId,
  useRef,
  useEffect,
} from "react";
import { FilePdf } from "@phosphor-icons/react/dist/csr/FilePdf";
import { Paperclip } from "@phosphor-icons/react/dist/csr/Paperclip";
import { PaperPlaneRight } from "@phosphor-icons/react/dist/csr/PaperPlaneRight";
import { categories } from "@gigwura/shared/categories";
import { formatGHS, type Pesewas } from "@gigwura/shared/money";
import { cx } from "../cx";
import { Button, Chip, IconButton } from "../primitives";
export type CategoryId = keyof typeof categories;
export type StampTone = "green" | "ochre" | "charcoal" | "red" | "onDark";
export function Stamp({
  label,
  ariaLabel,
  tone,
  size = "md",
  className,
}: {
  label: string;
  ariaLabel: string;
  tone: StampTone;
  size?: "sm" | "md";
  className?: string;
}) {
  const element = useRef<HTMLSpanElement>(null);
  const previous = useRef({ label, tone });
  useEffect(() => {
    const changed =
      previous.current.label !== label || previous.current.tone !== tone;
    previous.current = { label, tone };
    if (!changed || !element.current) return;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (reducedMotion.matches) return;
    const animation = element.current.animate(
      [
        { transform: "rotate(-6deg) scale(1.15)" },
        { transform: "rotate(-6deg) scale(1)" },
      ],
      { duration: 180, easing: "ease-out", iterations: 1 },
    );
    const stopForReducedMotion = () => {
      if (reducedMotion.matches) animation.cancel();
    };
    reducedMotion.addEventListener("change", stopForReducedMotion);
    void animation.finished
      .catch(() => {
        /* Cancellation is expected on a new state or unmount. */
      })
      .finally(() =>
        reducedMotion.removeEventListener("change", stopForReducedMotion),
      );
    return () => {
      animation.cancel();
      reducedMotion.removeEventListener("change", stopForReducedMotion);
    };
  }, [label, tone]);
  return (
    <span
      ref={element}
      role="img"
      aria-label={ariaLabel}
      data-stamp={tone}
      data-size={size}
      className={cx("gw-stamp", className)}
    >
      {label}
    </span>
  );
}
export function CategoryBand({
  categoryId,
  variant = "edge",
  children,
  className,
}: {
  categoryId: CategoryId;
  variant?: "edge" | "square" | "header";
  children?: ReactNode;
  className?: string;
}) {
  return (
    <span
      {...(variant !== "header" ? { "aria-hidden": true } : {})}
      className={cx("gw-category-band", className)}
      data-category={categoryId}
      data-variant={variant}
      style={{ backgroundColor: categories[categoryId].colour }}
    >
      {children}
    </span>
  );
}
export type SegmentState =
  | "released"
  | "funded"
  | "submitted"
  | "scheduled"
  | "awaiting_funding"
  | "refunded"
  | "in_dispute";
export function MilestoneBar({
  states,
  summary,
  className,
  retainer = false,
}: {
  states: SegmentState[];
  summary: string;
  className?: string;
  retainer?: boolean;
}) {
  return (
    <div className={cx("gw-milestones", className)}>
      <div className="gw-milestone-track" aria-hidden>
        {(retainer ? states.slice(-6) : states).map((state, index) => (
          <span key={index} data-state={state} />
        ))}
      </div>
      <p className="gw-hint">{summary}</p>
    </div>
  );
}
export function MoneyCard({
  label,
  amount,
  subline,
  stamp,
  children,
  confirming = false,
  className,
  hero = false,
}: {
  label: string;
  amount: Pesewas;
  subline?: string;
  stamp?: ReactNode;
  children?: ReactNode;
  confirming?: boolean;
  className?: string;
  hero?: boolean;
}) {
  return (
    <section
      className={cx("gw-money-card", className)}
      data-confirming={confirming || undefined}
      data-hero={hero || undefined}
      aria-busy={confirming}
    >
      <div className="gw-money-row">
        <div className="gw-money-copy">
          <p className="gw-money-label">{label}</p>
          <p className="gw-money-amount">{formatGHS(amount)}</p>
          {subline && <p className="gw-money-subline">{subline}</p>}
        </div>
        {stamp}
      </div>
      {children}
    </section>
  );
}
export function Bubble({
  children,
  self = false,
  sender,
  className,
}: {
  children: ReactNode;
  self?: boolean;
  sender?: string;
  className?: string;
}) {
  return (
    <div className={cx("gw-bubble", className)} data-self={self || undefined}>
      {sender && <p className="gw-bubble-sender">{sender}</p>}
      {children}
    </div>
  );
}
export function SystemLine({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return <p className={cx("gw-system-line", className)}>{children}</p>;
}
export function MaskNotice({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return <p className={cx("gw-mask-notice", className)}>{children}</p>;
}
export function QuickChips({
  items,
  onSelect,
  className,
}: {
  items: { id: string; label: string; categoryId?: CategoryId }[];
  onSelect: (label: string) => void;
  className?: string;
}) {
  return (
    <div className={cx("gw-quick-chips", className)}>
      {items.map((item) => (
        <Chip key={item.id} onPress={() => onSelect(item.label)}>
          {item.categoryId && (
            <CategoryBand categoryId={item.categoryId} variant="square" />
          )}
          {item.label}
        </Chip>
      ))}
    </div>
  );
}
export function Composer({
  label,
  placeholder,
  value,
  onChange,
  onSend,
  sendLabel,
  attachLabel,
  onAttach,
  disabled = false,
  className,
}: {
  label: string;
  placeholder?: string;
  value: string;
  onChange: (value: string) => void;
  onSend: () => void;
  sendLabel: string;
  attachLabel?: string;
  onAttach?: () => void;
  disabled?: boolean;
  className?: string;
}) {
  const id = useId();
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (value.trim() && !disabled) onSend();
  };
  return (
    <form className={cx("gw-composer", className)} onSubmit={submit}>
      {attachLabel && (
        <IconButton
          tone="ghost"
          aria-label={attachLabel}
          {...(onAttach ? { onPress: onAttach } : {})}
          isDisabled={disabled}
        >
          <Paperclip aria-hidden size={20} />
        </IconButton>
      )}
      <label className="gw-sr-only" htmlFor={id}>
        {label}
      </label>
      <input
        className="gw-input"
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        disabled={disabled}
      />
      <IconButton
        type="submit"
        aria-label={sendLabel}
        isDisabled={disabled || !value.trim()}
      >
        <PaperPlaneRight aria-hidden size={20} />
      </IconButton>
    </form>
  );
}
export function ActionBar({
  actions,
  children,
  className,
}: {
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cx("gw-action-bar", className)}>
      {actions && <div className="gw-actions">{actions}</div>}
      {children}
    </div>
  );
}
export function DeliveryCard({
  fileName,
  fileSummary,
  label,
  amount,
  subline,
  stamp,
  className,
}: {
  fileName: string;
  fileSummary: string;
  label: string;
  amount: Pesewas;
  subline: string;
  stamp: ReactNode;
  className?: string;
}) {
  return (
    <article className={cx("gw-delivery-card", className)}>
      <div className="gw-file-row">
        <FilePdf aria-hidden size={24} />
        <div>
          <p className="gw-strong">{fileName}</p>
          <p className="gw-hint">{fileSummary}</p>
        </div>
      </div>
      <MoneyCard
        label={label}
        amount={amount}
        subline={subline}
        stamp={stamp}
      />
    </article>
  );
}
export function OfferCard({
  title,
  summary,
  states,
  milestoneSummary,
  acceptLabel,
  declineLabel,
  onAccept,
  onDecline,
  className,
}: {
  title: string;
  summary: string;
  states: SegmentState[];
  milestoneSummary: string;
  acceptLabel: string;
  declineLabel: string;
  onAccept: () => void;
  onDecline: () => void;
  className?: string;
}) {
  return (
    <article className={cx("gw-card gw-stack", className)}>
      <h3>{title}</h3>
      <p>{summary}</p>
      <MilestoneBar states={states} summary={milestoneSummary} />
      <div className="gw-actions">
        <Button tone="outline" onPress={onDecline}>
          {declineLabel}
        </Button>
        <Button tone="money" onPress={onAccept}>
          {acceptLabel}
        </Button>
      </div>
    </article>
  );
}
