"use client";
import { NumberField, Label, Input, Text } from "react-aria-components";
import { toPesewas, type Pesewas } from "@gigwura/shared/money";
import { cx } from "./cx";

/** Currency display is separate from the value: callers only receive integer pesewas. */
export function MoneyInput({
  label,
  value,
  onChange,
  hint,
  error,
  isDisabled = false,
  className,
}: {
  label: string;
  value: Pesewas | null;
  onChange: (value: Pesewas | null) => void;
  hint?: string;
  error?: string;
  isDisabled?: boolean;
  className?: string;
}) {
  return (
    <NumberField
      value={value === null ? NaN : value / 100}
      onChange={(amount) => {
        if (!Number.isFinite(amount)) {
          onChange(null);
          return;
        }
        try {
          onChange(toPesewas(amount));
        } catch {
          onChange(null);
        }
      }}
      minValue={0}
      maxValue={999999999.99}
      step={0.01}
      isWheelDisabled
      isDisabled={isDisabled}
      isInvalid={Boolean(error)}
      formatOptions={{
        useGrouping: false,
        maximumFractionDigits: 2,
        minimumFractionDigits: 2,
      }}
      className={cx("gw-field gw-money-input", className)}
    >
      <Label className="gw-label">{label}</Label>
      <div className="gw-currency-input">
        <span aria-hidden>GH₵</span>
        <Input
          className="gw-input"
          onChange={(event) => {
            // Clearing is a value change, even if Save is pressed before blur commits.
            if (event.target.value === "") onChange(null);
          }}
        />
      </div>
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
    </NumberField>
  );
}
