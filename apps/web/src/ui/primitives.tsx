"use client";

// Adapted from BoardUI's MIT-licensed free component patterns; see THIRD-PARTY.md.
import { useId, type ReactNode, type ComponentProps } from "react";
import {
  Button as AriaButton,
  TextField,
  Input as AriaInput,
  TextArea as AriaTextArea,
  Label,
  Text,
  Checkbox as AriaCheckbox,
  RadioGroup,
  Radio,
  Switch as AriaSwitch,
  Tabs as AriaTabs,
  TabList,
  Tab,
  TabPanel,
  Select as AriaSelect,
  SelectValue,
  Popover,
  ListBox,
  ListBoxItem,
  ComboBox,
  ModalOverlay,
  Modal,
  Dialog as AriaDialog,
  Heading,
  FileTrigger,
} from "react-aria-components";
import { CaretDown } from "@phosphor-icons/react/dist/csr/CaretDown";
import { Check } from "@phosphor-icons/react/dist/csr/Check";
import { X } from "@phosphor-icons/react/dist/csr/X";
import { UploadSimple } from "@phosphor-icons/react/dist/csr/UploadSimple";
import { cx } from "./cx";
import { ToastIcon, type ToastTone } from "./toast";
export type ButtonTone =
  "primary" | "money" | "outline" | "ghost" | "danger" | "onDark";
export function Button({
  tone = "primary",
  className,
  ...props
}: Omit<ComponentProps<typeof AriaButton>, "className"> & {
  tone?: ButtonTone;
  className?: string;
}) {
  return (
    <AriaButton
      {...props}
      data-tone={tone}
      className={cx("gw-button", className)}
    />
  );
}
export function IconButton({
  className,
  ...props
}: Omit<ComponentProps<typeof Button>, "className"> & {
  "aria-label": string;
  className?: string;
}) {
  return <Button {...props} className={cx("gw-icon-button", className)} />;
}
export function Field({
  id,
  label,
  hint,
  error,
  children,
  className,
}: {
  id: string;
  label: string;
  hint?: string;
  error?: string;
  className?: string;
  children: (props: {
    id: string;
    "aria-describedby"?: string;
    "aria-invalid"?: true;
  }) => ReactNode;
}) {
  const describedBy = [hint ? `${id}-hint` : null, error ? `${id}-error` : null]
    .filter(Boolean)
    .join(" ");
  return (
    <div
      className={cx("gw-field", className)}
      data-invalid={Boolean(error) || undefined}
    >
      <label className="gw-label" htmlFor={id}>
        {label}
      </label>
      {children({
        id,
        ...(describedBy ? { "aria-describedby": describedBy } : {}),
        ...(error ? { "aria-invalid": true as const } : {}),
      })}
      {hint && (
        <p id={`${id}-hint`} className="gw-hint">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="gw-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
type TextProps = Omit<
  ComponentProps<typeof TextField>,
  "children" | "className"
> & {
  label: string;
  hint?: string;
  error?: string;
  placeholder?: string;
  className?: string;
  autoComplete?: string;
};
export function Input({
  label,
  hint,
  error,
  placeholder,
  className,
  autoComplete,
  ...props
}: TextProps) {
  return (
    <TextField
      {...props}
      isInvalid={Boolean(error)}
      className={cx("gw-field", className)}
    >
      <Label className="gw-label">{label}</Label>
      <AriaInput
        {...(placeholder ? { placeholder } : {})}
        {...(autoComplete ? { autoComplete } : {})}
        className="gw-input"
      />
      {hint && (
        <Text slot="description" className="gw-hint">
          {hint}
        </Text>
      )}
      {error && (
        <Text slot="errorMessage" className="gw-error">
          {error}
        </Text>
      )}
    </TextField>
  );
}
export function Textarea({
  label,
  hint,
  error,
  placeholder,
  className,
  ...props
}: TextProps) {
  return (
    <TextField
      {...props}
      isInvalid={Boolean(error)}
      className={cx("gw-field", className)}
    >
      <Label className="gw-label">{label}</Label>
      <AriaTextArea
        {...(placeholder ? { placeholder } : {})}
        className="gw-input gw-textarea"
      />
      {hint && (
        <Text slot="description" className="gw-hint">
          {hint}
        </Text>
      )}
      {error && (
        <Text slot="errorMessage" className="gw-error">
          {error}
        </Text>
      )}
    </TextField>
  );
}
export function OtpInput(props: Omit<TextProps, "autoComplete">) {
  return (
    <Input
      {...props}
      autoComplete="one-time-code"
      inputMode="numeric"
      pattern="[0-9]{6}"
      maxLength={6}
      className={cx("gw-otp", props.className)}
    />
  );
}
export function Checkbox({
  className,
  children,
  ...props
}: Omit<ComponentProps<typeof AriaCheckbox>, "className" | "children"> & {
  children: ReactNode;
  className?: string;
}) {
  return (
    <AriaCheckbox {...props} className={cx("gw-checkbox", className)}>
      <span className="gw-checkmark">
        <Check aria-hidden size={16} />
      </span>
      {children}
    </AriaCheckbox>
  );
}
export function Switch({
  className,
  children,
  ...props
}: Omit<ComponentProps<typeof AriaSwitch>, "className" | "children"> & {
  children: ReactNode;
  className?: string;
}) {
  return (
    <AriaSwitch {...props} className={cx("gw-switch", className)}>
      <span>{children}</span>
      <span className="gw-switch-track">
        <span />
      </span>
    </AriaSwitch>
  );
}
export type Choice = { id: string; label: string };
export function RadioField({
  label,
  options,
  className,
  ...props
}: Omit<ComponentProps<typeof RadioGroup>, "className" | "children"> & {
  label: string;
  options: Choice[];
  className?: string;
}) {
  return (
    <RadioGroup {...props} className={cx("gw-field", className)}>
      <Label className="gw-label">{label}</Label>
      {options.map((option) => (
        <Radio className="gw-radio" key={option.id} value={option.id}>
          <span />
          {option.label}
        </Radio>
      ))}
    </RadioGroup>
  );
}
export function SegmentedControl({
  className,
  ...props
}: ComponentProps<typeof RadioField>) {
  return <RadioField {...props} className={cx("gw-segmented", className)} />;
}
export function Chip({
  selected = false,
  className,
  ...props
}: Omit<ComponentProps<typeof Button>, "tone" | "className"> & {
  selected?: boolean;
  className?: string;
}) {
  return (
    <Button
      {...props}
      tone={selected ? "primary" : "outline"}
      aria-pressed={selected}
      data-selected={selected || undefined}
      className={cx("gw-chip", className)}
    />
  );
}
export function Pill({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return <span className={cx("gw-pill", className)}>{children}</span>;
}
export function Select({
  label,
  options,
  className,
  ...props
}: Omit<ComponentProps<typeof AriaSelect>, "children" | "className"> & {
  label: string;
  options: Choice[];
  className?: string;
}) {
  return (
    <AriaSelect
      {...props}
      placeholder={label}
      className={cx("gw-field", className)}
    >
      <Label className="gw-label">{label}</Label>
      <AriaButton className="gw-input gw-select-trigger">
        <SelectValue />
        <CaretDown aria-hidden size={20} />
      </AriaButton>
      <Popover className="gw-popover">
        <ListBox items={options} className="gw-listbox">
          {(item) => (
            <ListBoxItem
              id={item.id}
              textValue={item.label}
              className="gw-option"
            >
              {item.label}
            </ListBoxItem>
          )}
        </ListBox>
      </Popover>
    </AriaSelect>
  );
}
export function Combobox({
  label,
  options,
  className,
  ...props
}: Omit<
  ComponentProps<typeof ComboBox>,
  "children" | "className" | "items" | "defaultItems"
> & { label: string; options: Choice[]; className?: string }) {
  return (
    <ComboBox
      {...props}
      defaultItems={options}
      className={cx("gw-field", className)}
    >
      <Label className="gw-label">{label}</Label>
      <div className="gw-combobox">
        <AriaInput className="gw-input" />
        <AriaButton className="gw-icon-button" aria-label={label}>
          <CaretDown aria-hidden size={20} />
        </AriaButton>
      </div>
      <Popover className="gw-popover">
        <ListBox className="gw-listbox">
          {(item: Choice) => (
            <ListBoxItem
              id={item.id}
              textValue={item.label}
              className="gw-option"
            >
              {item.label}
            </ListBoxItem>
          )}
        </ListBox>
      </Popover>
    </ComboBox>
  );
}
export function Tabs({
  label,
  items,
  className,
}: {
  label: string;
  items: (Choice & { content: ReactNode })[];
  className?: string;
}) {
  return (
    <AriaTabs className={cx(className)}>
      <TabList aria-label={label} className="gw-tablist">
        {items.map((item) => (
          <Tab key={item.id} id={item.id} className="gw-tab">
            {item.label}
          </Tab>
        ))}
      </TabList>
      {items.map((item) => (
        <TabPanel key={item.id} id={item.id} className="gw-tabpanel">
          {item.content}
        </TabPanel>
      ))}
    </AriaTabs>
  );
}
export function Dialog({
  title,
  closeLabel,
  children,
  isOpen,
  onOpenChange,
  sheet = false,
  className,
}: {
  title: string;
  closeLabel: string;
  children: ReactNode;
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  sheet?: boolean;
  className?: string;
}) {
  return (
    <ModalOverlay
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      isDismissable
      className="gw-overlay"
      data-sheet={sheet || undefined}
    >
      <Modal
        className={cx("gw-modal", className)}
        data-sheet={sheet || undefined}
      >
        <AriaDialog className="gw-dialog">
          <div className="gw-row">
            <Heading slot="title">{title}</Heading>
            <IconButton
              tone="ghost"
              aria-label={closeLabel}
              onPress={() => onOpenChange(false)}
            >
              <X aria-hidden size={20} />
            </IconButton>
          </div>
          {children}
        </AriaDialog>
      </Modal>
    </ModalOverlay>
  );
}
export function Sheet(props: Omit<ComponentProps<typeof Dialog>, "sheet">) {
  return <Dialog {...props} sheet />;
}
export function Toast({
  children,
  className,
  tone = "info",
}: {
  children: ReactNode;
  className?: string;
  tone?: ToastTone;
}) {
  return (
    <div className={cx("gw-toast", className)} data-tone={tone} role="status">
      <ToastIcon tone={tone} />
      <div>{children}</div>
    </div>
  );
}
export function NotificationItem({
  title,
  description,
  unread = false,
  className,
}: {
  title: string;
  description: string;
  unread?: boolean;
  className?: string;
}) {
  return (
    <article
      className={cx("gw-notification", className)}
      data-unread={unread || undefined}
    >
      <h3>{title}</h3>
      <p>{description}</p>
    </article>
  );
}
export function Skeleton({
  label,
  className,
}: {
  label: string;
  className?: string;
}) {
  return (
    <div
      role="status"
      aria-label={label}
      className={cx("gw-skeleton", className)}
    >
      <span className="gw-sr-only">{label}</span>
    </div>
  );
}
export function FileUpload({
  label,
  onSelect,
  className,
}: {
  label: string;
  onSelect: (files: FileList | null) => void;
  className?: string;
}) {
  return (
    <FileTrigger onSelect={onSelect} allowsMultiple>
      <Button tone="outline" className={cx(className)}>
        <UploadSimple aria-hidden size={20} />
        {label}
      </Button>
    </FileTrigger>
  );
}
export function Meter({
  label,
  value,
  maxValue = 100,
  className,
}: {
  label: string;
  value: number;
  maxValue?: number;
  className?: string;
}) {
  const id = useId();
  return (
    <div className={cx("gw-meter", className)}>
      <label htmlFor={id}>{label}</label>
      <meter id={id} min={0} max={maxValue} value={value}>
        {value} / {maxValue}
      </meter>
    </div>
  );
}
export function Avatar({
  name,
  className,
}: {
  name: string;
  className?: string;
}) {
  return (
    <span aria-hidden className={cx("gw-avatar", className)}>
      {name
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((part) => part[0])
        .join("")}
    </span>
  );
}
export function Pagination({
  page,
  pages,
  label,
  previousLabel,
  nextLabel,
  onChange,
  className,
}: {
  page: number;
  pages: number;
  label: string;
  previousLabel: string;
  nextLabel: string;
  onChange: (page: number) => void;
  className?: string;
}) {
  const id = useId();
  return (
    <nav aria-label={label} className={cx("gw-pagination", className)}>
      <Button
        tone="outline"
        isDisabled={page <= 1}
        onPress={() => onChange(page - 1)}
      >
        {previousLabel}
      </Button>
      <output id={id}>
        {page} / {pages}
      </output>
      <Button
        tone="outline"
        isDisabled={page >= pages}
        onPress={() => onChange(page + 1)}
      >
        {nextLabel}
      </Button>
    </nav>
  );
}
