"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
export function ReviewForm({
  kind,
  available = true,
  id,
  decisions,
  codes = [],
  allowOverride = false,
  defaultExpiry,
  practising = false,
  action,
}: {
  available?: boolean;
  kind: "applications" | "kyc" | "credentials" | "services" | "jobs";
  id: string;
  decisions: string[];
  codes?: { value: string; label: string }[];
  allowOverride?: boolean;
  defaultExpiry?: string;
  practising?: boolean;
  action: (input: unknown) => Promise<{ ok: boolean; errorKey?: string }>;
}) {
  const t = useTranslations(),
    router = useRouter(),
    [decision, setDecision] = useState(decisions[0] ?? ""),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState<string | null>(null);
  const label = (key: string) => t(`admin.operations.${key}`);
  if (!available) return message ? <p role="status">{t(message)}</p> : null;
  return (
    <form
      className="admin-review-form"
      onSubmit={(event) => {
        void (async () => {
          event.preventDefault();
          setBusy(true);
          setMessage(null);
          const data = new FormData(event.currentTarget),
            field = (name: string) => {
              const value = data.get(name);
              return typeof value === "string" ? value : "";
            },
            reason = field("reason"),
            note = field("note"),
            reasons = data
              .getAll("codes")
              .filter((value): value is string => typeof value === "string"),
            override = field("override").trim();
          const input =
            kind === "applications"
              ? {
                  userId: id,
                  decision,
                  reasons,
                  note,
                  reason,
                  ...(override ? { overrideReason: override } : {}),
                }
              : kind === "jobs"
                ? { id, decision, reasons, note, reason }
                : kind === "kyc"
                  ? { id, decision, reason }
                  : kind === "credentials"
                    ? {
                        id,
                        reason,
                        decision: {
                          status: decision,
                          note: reason,
                          ...(decision === "verified"
                            ? {
                                expiresAt: `${field("expiry")}T23:59:59Z`,
                                practisingConfirmed:
                                  data.get("practising") === "on",
                              }
                            : {}),
                        },
                      }
                    : {
                        reason,
                        decision: {
                          serviceId: id,
                          decision,
                          reasonCodes: reasons,
                          note,
                        },
                      };
          try {
            const result = await action(input);
            setMessage(
              result.ok
                ? "admin.operations.saved"
                : (result.errorKey ?? "errors.generic"),
            );
            if (result.ok) router.refresh();
          } catch {
            setMessage("errors.generic");
          } finally {
            setBusy(false);
          }
        })();
      }}
    >
      <h3>{label("decision")}</h3>
      <label className="gw-field">
        {label("decision")}
        <select
          className="gw-input"
          value={decision}
          onChange={(event) => setDecision(event.target.value)}
        >
          {decisions.map((value) => (
            <option key={value} value={value}>
              {label(
                value === "open" || value === "keep"
                  ? "approved"
                  : value === "close"
                    ? "markClosed"
                    : value,
              )}
            </option>
          ))}
        </select>
      </label>
      {codes.length > 0 &&
        decision !== "approved" &&
        decision !== "published" && (
          <fieldset>
            <legend>{label("reasonCodes")}</legend>
            {codes.map((code) => (
              <label className="admin-checkbox" key={code.value}>
                <input type="checkbox" name="codes" value={code.value} />
                {code.label}
              </label>
            ))}
          </fieldset>
        )}
      {(kind === "applications" || kind === "services" || kind === "jobs") && (
        <label className="gw-field">
          {label("note")}
          <textarea className="gw-input" name="note" maxLength={1000} />
        </label>
      )}
      {kind === "credentials" && decision === "verified" && (
        <>
          <label className="gw-field">
            {label("expiry")}
            <input
              className="gw-input"
              name="expiry"
              type="date"
              defaultValue={defaultExpiry}
              required
            />
          </label>
          {practising && (
            <label className="admin-checkbox">
              <input type="checkbox" name="practising" />
              {label("practising")}
            </label>
          )}
        </>
      )}
      {allowOverride && decision === "approved" && (
        <label className="gw-field">
          {label("override")}
          <textarea
            className="gw-input"
            name="override"
            minLength={10}
            maxLength={500}
            required
          />
        </label>
      )}
      <label className="gw-field">
        {label("reason")}
        <textarea
          className="gw-input"
          name="reason"
          minLength={10}
          maxLength={1000}
          required
        />
      </label>
      {message && <p role="status">{t(message)}</p>}
      <button className="gw-button" type="submit" disabled={busy}>
        {label("submit")}
      </button>
    </form>
  );
}
