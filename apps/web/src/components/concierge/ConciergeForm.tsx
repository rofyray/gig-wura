"use client";
import { useActionState, useEffect, useRef } from "react";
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
type Turnstile = {
  render: (container: HTMLElement, options: { sitekey: string }) => string;
  remove: (id: string) => void;
};
export function ConciergeForm({
  action,
  categories,
  guest,
  siteKey,
  nonce,
}: {
  action: (previous: unknown, form: FormData) => Promise<Exclude<Result, null>>;
  categories: { id: string; name: string }[];
  guest: boolean;
  siteKey: string | null;
  nonce: string;
}) {
  const t = useTranslations(),
    [state, submit, pending] = useActionState(action, null),
    captcha = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!guest || !siteKey || !captcha.current) return;
    let widget: string | undefined;
    const script = document.createElement("script");
    script.src =
      "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    script.async = true;
    script.nonce = nonce;
    script.onload = () => {
      const api = (window as Window & { turnstile?: Turnstile }).turnstile;
      if (api && captcha.current)
        widget = api.render(captcha.current, { sitekey: siteKey });
    };
    document.head.appendChild(script);
    return () => {
      if (widget)
        (window as Window & { turnstile?: Turnstile }).turnstile?.remove(
          widget,
        );
      script.remove();
    };
  }, [guest, siteKey, nonce]);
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
      {guest && <div ref={captcha} />}{" "}
      {state && !state.ok && (
        <p className="dis-error" role="alert">
          {t(state.errorKey)}
        </p>
      )}
      <button
        className="gw-button"
        data-tone="primary"
        type="submit"
        disabled={pending}
      >
        {t(pending ? "common.label.saving" : "concierge.submit")}
      </button>
    </form>
  );
}
