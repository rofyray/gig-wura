import type { ReactNode } from "react";
import { SquaresFour } from "@phosphor-icons/react/dist/ssr";
import { getT } from "@/lib/i18n";
import "../search/discovery.css";
export async function PublicFrame({
  children,
  homepage = false,
}: {
  children: ReactNode;
  homepage?: boolean;
}) {
  const t = await getT();
  return (
    <>
      {homepage && <div className="dis-woven-strip" aria-hidden="true" />}
      <a className="dis-skip" href="#main">
        {t("nav.skipToContent")}
      </a>
      <header className="dis-header">
        <a href="/" className="gw-brand">
          <span className="dis-logo" aria-hidden>
            <SquaresFour size={23} weight="fill" />
          </span>
          {t("nav.brand")}
        </a>
        <nav aria-label={t("nav.brand")}>
          <a href="/search">{t("discover.browse.services")}</a>
          <a href="/browse/talent">{t("discover.browse.freelancers")}</a>
          <a href="/concierge">{t("concierge.title")}</a>
          <a className="gw-button" data-tone="primary" href="/sign-in">
            {t("common.action.signIn")}
          </a>
        </nav>
      </header>
      <main id="main" className="gw-main dis-main">
        {children}
      </main>
      <footer className="dis-footer">
        <p>{t("landing.footer.tagline")}</p>
        <nav>
          <a href="/how-ranking-works">{t("landing.footer.howRanking")}</a>
          <a href="/legal/terms">{t("landing.footer.terms")}</a>
          <a href="/legal/privacy">{t("landing.footer.privacy")}</a>
          <a href="/legal/refunds">{t("legal.refunds.title")}</a>
          <a href="/how-securepay-works">{t("legal.pilot.securepay.title")}</a>
          <a href="/help">{t("landing.footer.help")}</a>
        </nav>
        <p>
          {t("landing.footer.copyright", { year: new Date().getFullYear() })}
        </p>
      </footer>
    </>
  );
}
