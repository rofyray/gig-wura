"use client";
import Link from "next/link";
import { useRef, useState, type PointerEvent } from "react";
import { useTranslations } from "next-intl";
import { SquaresFour } from "@phosphor-icons/react/dist/csr/SquaresFour";
export function MotionFooter({ year }: { year: number }) {
  const t = useTranslations(),
    footer = useRef<HTMLElement>(null);
  const [paused, setPaused] = useState(false);
  function magnet(event: PointerEvent<HTMLAnchorElement>) {
    if (
      event.pointerType !== "mouse" ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      return;
    const r = event.currentTarget.getBoundingClientRect();
    event.currentTarget.style.translate = `${(event.clientX - r.left - r.width / 2) * 0.08}px ${(event.clientY - r.top - r.height / 2) * 0.08}px`;
  }
  const links = [
    ["/how-ranking-works", "landing.footer.howRanking"],
    ["/legal/terms", "landing.footer.terms"],
    ["/legal/privacy", "landing.footer.privacy"],
    ["/legal/refunds", "legal.refunds.title"],
    ["/how-securepay-works", "legal.pilot.securepay.title"],
    ["/help", "landing.footer.help"],
  ] as const;
  return (
    <footer className="motion-footer" ref={footer} data-paused={paused}>
      <div className="footer-marquee" aria-hidden>
        <div>
          {[0, 1].map((i) => (
            <span key={i}>
              {t("landing.footer.ribbon")}{" "}
              <SquaresFour weight="fill" size={22} />{" "}
              {t("landing.footer.ribbon")}{" "}
              <SquaresFour weight="fill" size={22} />
            </span>
          ))}
        </div>
      </div>
      <div className="footer-center">
        <p className="footer-eyebrow">{t("landing.footer.tagline")}</p>
        <h2>{t("landing.footer.headline")}</h2>
        <div className="footer-actions">
          <Link
            href="/search"
            className="footer-pill footer-primary"
            onPointerMove={magnet}
            onPointerLeave={(e) => {
              e.currentTarget.style.translate = "";
            }}
          >
            {t("landing.hero.ctaClient")}
          </Link>
          <Link
            href="/sign-up?mode=freelancer"
            className="footer-pill"
            onPointerMove={magnet}
            onPointerLeave={(e) => {
              e.currentTarget.style.translate = "";
            }}
          >
            {t("landing.forFreelancers.cta")}
          </Link>
        </div>
        <nav aria-label={t("landing.footer.legal")}>
          {links.map(([href, key]) => (
            <Link key={href} href={href}>
              {t(key)}
            </Link>
          ))}
        </nav>
      </div>
      <div className="footer-wordmark" aria-hidden>
        GigWura
      </div>
      <div className="footer-bottom">
        <button
          type="button"
          aria-pressed={paused}
          onClick={() => setPaused(!paused)}
        >
          {t("landing.footer.pauseMotion")}
        </button>
        <p>{t("landing.footer.copyright", { year })}</p>
        <button
          type="button"
          onClick={() =>
            window.scrollTo({
              top: 0,
              behavior: window.matchMedia("(prefers-reduced-motion: reduce)")
                .matches
                ? "instant"
                : "smooth",
            })
          }
        >
          {t("landing.footer.backToTop")}
        </button>
      </div>
    </footer>
  );
}
