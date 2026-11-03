"use client";
import { useEffect, useRef } from "react";
import { useTranslations } from "next-intl";
import { X } from "@phosphor-icons/react/dist/csr/X";
const storageKey = "gigwura-beta-welcome-v1";
export function BetaWelcome() {
  const t = useTranslations(),
    dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    try {
      if (localStorage.getItem(storageKey)) return;
    } catch {
      /* Storage may be disabled. */
    }
    dialog.current?.showModal();
  }, []);
  function dismiss() {
    try {
      localStorage.setItem(storageKey, "dismissed");
    } catch {
      /* Keep dismissal usable without storage. */
    }
    dialog.current?.close();
  }
  return (
    <dialog
      ref={dialog}
      className="beta-welcome"
      aria-labelledby="beta-title"
      aria-describedby="beta-body"
      onCancel={(event) => {
        event.preventDefault();
        dismiss();
      }}
    >
      <button
        type="button"
        className="beta-close"
        aria-label={t("common.action.close")}
        onClick={dismiss}
      >
        <X size={22} aria-hidden />
      </button>
      <span className="beta-label">{t("nav.brand")}</span>
      <h2 id="beta-title">{t("demo.betaTitle")}</h2>
      <p id="beta-body">{t("demo.betaBody")}</p>
      <button
        type="button"
        className="gw-button"
        data-tone="primary"
        onClick={dismiss}
      >
        {t("demo.betaContinue")}
      </button>
    </dialog>
  );
}
