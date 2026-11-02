"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Button, Textarea } from "../../../ui/primitives";
export function NoteForm({
  userId,
  action,
}: {
  userId: string;
  action: (input: unknown) => Promise<{ ok: boolean; errorKey?: string }>;
}) {
  const t = useTranslations("admin.userManager"),
    errors = useTranslations(),
    router = useRouter();
  const [body, setBody] = useState(""),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  return (
    <form
      className="admin-stack"
      onSubmit={(e) => {
        e.preventDefault();
        setBusy(true);
        void action({ userId, body })
          .then((result) => {
            setMessage(
              result.ok
                ? t("noteSaved")
                : errors(result.errorKey ?? "errors.generic"),
            );
            if (result.ok) {
              setBody("");
              router.refresh();
            }
          })
          .catch(() => setMessage(errors("errors.generic")))
          .finally(() => setBusy(false));
      }}
    >
      <Textarea
        label={t("noteBody")}
        value={body}
        onChange={setBody}
        maxLength={4000}
        isRequired
      />
      <Button type="submit" isDisabled={busy || !body.trim()}>
        {t("addNote")}
      </Button>
      {message && <p role="status">{message}</p>}
    </form>
  );
}
