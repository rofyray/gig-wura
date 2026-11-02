"use client";
import { useState } from "react";
import { useT } from "@/hooks/useT";
import { Combobox, Button } from "@/ui/primitives";
export function Tags({
  label,
  hint,
  values,
  suggestions,
  onChange,
}: {
  label: string;
  hint: string;
  values: string[];
  suggestions: string[];
  onChange: (values: string[]) => void;
}) {
  const t = useT();
  const [input, setInput] = useState("");
  const [version, setVersion] = useState(0);
  function add(value = input) {
    const next = Array.from(
      new Set([
        ...values,
        ...value
          .split(",")
          .map((v) => v.trim())
          .filter(Boolean),
      ]),
    );
    if (next.length <= 15) {
      onChange(next);
      setInput("");
      setVersion((value) => value + 1);
    }
  }
  return (
    <div className="gw-flow-stack">
      <Combobox
        label={label}
        allowsCustomValue
        key={version}
        autoFocus={version > 0}
        inputValue={input}
        onInputChange={setInput}
        options={suggestions.map((id) => ({ id, label: id }))}
        onSelectionChange={(key) => {
          if (key) add(String(key));
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            add();
          }
        }}
      />
      <p className="gw-hint">{hint}</p>
      <div className="gw-flow-nav">
        {values.map((value) => (
          <Button
            key={value}
            tone="outline"
            aria-label={`${t("common.action.remove")}: ${value}`}
            onPress={() => onChange(values.filter((v) => v !== value))}
          >
            {value} ×
          </Button>
        ))}
      </div>
      <Button
        tone="outline"
        isDisabled={!input.trim() || values.length >= 15}
        onPress={() => add()}
      >
        {t("common.action.save")}
      </Button>
    </div>
  );
}
