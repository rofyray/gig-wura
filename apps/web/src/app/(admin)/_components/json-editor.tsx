"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Button, Textarea } from "../../../ui/primitives";
export function JsonEditor({
  initial,
  action,
}: {
  initial: unknown;
  action: (input: unknown) => Promise<{ ok: boolean; errorKey?: string }>;
}) {
  const t = useTranslations("admin.editor");
  const errors = useTranslations();
  const router = useRouter();
  const [value, setValue] = useState(JSON.stringify(initial, null, 2));
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="admin-stack"
      onSubmit={(e) => {
        e.preventDefault();
        let input: unknown;
        try {
          input = JSON.parse(value);
        } catch {
          setMessage(errors("errors.validation"));
          return;
        }
        setBusy(true);
        void action(input)
          .then((result) => {
            setMessage(
              result.ok
                ? t("saved")
                : errors(result.errorKey ?? "errors.generic"),
            );
            if (result.ok) router.refresh();
          })
          .catch(() => setMessage(errors("errors.generic")))
          .finally(() => setBusy(false));
      }}
    >
      <Textarea label={t("values")} value={value} onChange={setValue} />
      <Button type="submit" isDisabled={busy}>
        {t("save")}
      </Button>
      {message && <p role="status">{message}</p>}
    </form>
  );
}
