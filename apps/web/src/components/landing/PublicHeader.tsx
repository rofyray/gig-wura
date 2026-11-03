"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { SquaresFour } from "@phosphor-icons/react/dist/csr/SquaresFour";
import { List } from "@phosphor-icons/react/dist/csr/List";
import { X } from "@phosphor-icons/react/dist/csr/X";
export function PublicHeader() {
  const t = useTranslations(),
    pathname = usePathname();
  const [scrolled, setScrolled] = useState(false),
    [open, setOpen] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const update = () => setScrolled(window.scrollY > 10);
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, []);
  useEffect(() => {
    setOpen(false);
  }, [pathname]);
  useEffect(() => {
    const media = window.matchMedia("(min-width: 768px)");
    const close = () => {
      if (media.matches) setOpen(false);
    };
    media.addEventListener("change", close);
    return () => media.removeEventListener("change", close);
  }, []);
  return (
    <header
      className="public-header"
      data-scrolled={scrolled}
      data-open={open}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          setOpen(false);
          toggle.current?.focus();
        }
      }}
    >
      <div className="public-header-row">
        <Link href="/" className="gw-brand" onClick={() => setOpen(false)}>
          <span className="dis-logo" aria-hidden>
            <SquaresFour size={23} weight="fill" />
          </span>
          {t("nav.brand")}
        </Link>
        <button
          ref={toggle}
          type="button"
          className="public-menu-toggle"
          aria-expanded={open}
          aria-controls="public-navigation"
          aria-label={t(open ? "common.action.close" : "landing.header.menu")}
          onClick={() => setOpen(!open)}
        >
          {open ? <X size={24} aria-hidden /> : <List size={24} aria-hidden />}
        </button>
        <nav
          id="public-navigation"
          aria-label={t("nav.brand")}
          onClick={(event) => {
            if ((event.target as HTMLElement).closest("a")) setOpen(false);
          }}
        >
          <Link href="/search">{t("discover.browse.services")}</Link>
          <Link href="/browse/talent">{t("discover.browse.freelancers")}</Link>
          <Link href="/concierge">{t("concierge.title")}</Link>
          <Link className="gw-button" data-tone="primary" href="/sign-in">
            {t("common.action.signIn")}
          </Link>
        </nav>
      </div>
    </header>
  );
}
