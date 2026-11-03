import type { ReactNode } from "react";
import { PublicHeader } from "./PublicHeader";
import { MotionFooter } from "./MotionFooter";
import { BetaWelcome } from "./BetaWelcome";
import "./public-chrome.css";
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
      <PublicHeader />
      <noscript>
        <style>{`.public-header nav { display: flex; } .public-menu-toggle { display: none; }`}</style>
      </noscript>
      {homepage && process.env.NEXT_PUBLIC_DEMO_MODE === "true" && (
        <BetaWelcome />
      )}
      <main id="main" className="gw-main dis-main">
        {children}
      </main>
      <MotionFooter year={new Date().getFullYear()} />
    </>
  );
}
