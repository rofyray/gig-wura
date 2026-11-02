"use client";
import { useActionState } from "react";
import { Turnstile } from "../auth/Turnstile";
import { NonceProvider } from "../auth/Nonce";
import { useTurnstileChallenge } from "../auth/useTurnstileChallenge";
import { useTranslations } from "next-intl";
type Result =
  | {
      ok: true;
      id: string;
      reference: string;
      whatsapp: string | null;
      channel: string;
    }
  | { ok: false; errorKey: string }
  | null;
export function ConciergeForm({
  action,
  categories,
  guest,
  nonce,
}: {
  action: (previous: unknown, form: FormData) => Promise<Exclude<Result, null>>;
  categories: { id: string; name: string }[];
  guest: boolean;
  nonce: string;
}) {
  const t = useTranslations();
  const captcha = useTurnstileChallenge();
  const [state, submit, pending] = useActionState(
    async (previous: Result, form: FormData) => {
      if (guest) form.set("cf-turnstile-response", captcha.consume() ?? "");
      return action(previous, form);
    },
    null,
  );
  if (state?.ok)
    return (
      <div className="dis-card" role="status">
        <h2>{t("concierge.done.title")}</h2>
        <p>
          {t("concierge.done.body", {
            channel: t(`concierge.prefers.${state.channel}`),
          })}
        </p>
        <strong>{state.reference}</strong>
        {state.whatsapp && (
          <a
            className="gw-button"
            data-tone="primary"
            href={state.whatsapp}
            target="_blank"
            rel="noopener noreferrer"
          >
            {t("common.action.getHelp")}
          </a>
        )}
        {
          <a href={`/concierge/${state.id}`}>
            {t("concierge.shortlist.title")}
          </a>
        }
      </div>
    );
  return (
    <form action={submit}>
      <label className="dis-field">
        {t("concierge.need")}
        <textarea
          name="need"
          minLength={20}
          maxLength={3000}
          required
          aria-describedby="need-hint"
        />
      </label>
      <p id="need-hint" className="dis-muted">
        {t("concierge.needHint")}
      </p>
      <label className="dis-field">
        {t("concierge.category")}
        <select name="categoryId">
          <option value="">{t("common.label.optional")}</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </label>
      {[
        { name: "budgetHint", key: "concierge.budget" },
        { name: "timelineHint", key: "concierge.timing" },
        { name: "name", key: "concierge.name" },
        { name: "phone", key: "concierge.phone" },
        { name: "email", key: "concierge.email" },
      ].map((f) => (
        <label key={f.name} className="dis-field">
          {t(f.key)}
          <input
            name={f.name}
            type={
              f.name === "email" ? "email" : f.name === "phone" ? "tel" : "text"
            }
            maxLength={f.name === "name" ? 100 : 200}
            required={f.name === "name"}
            autoComplete={
              f.name === "name"
                ? "name"
                : f.name === "phone"
                  ? "tel"
                  : f.name === "email"
                    ? "email"
                    : "off"
            }
          />
        </label>
      ))}
      <label className="dis-field">
        {t("concierge.prefers.label")}
        <select name="prefers" defaultValue="whatsapp">
          {["whatsapp", "call", "email"].map((c) => (
            <option key={c} value={c}>
              {t(`concierge.prefers.${c}`)}
            </option>
          ))}
        </select>
      </label>
      {guest && (
        <NonceProvider nonce={nonce}>
          <Turnstile key={captcha.generation} onToken={captcha.onToken} />
        </NonceProvider>
      )}
      {state && !state.ok && (
        <p className="dis-error" role="alert">
          {t(state.errorKey)}
        </p>
      )}
      <button
        className="gw-button"
        data-tone="primary"
        type="submit"
        disabled={pending || (guest && captcha.waiting)}
      >
        {t(pending ? "common.label.saving" : "concierge.submit")}
      </button>
    </form>
  );
}
