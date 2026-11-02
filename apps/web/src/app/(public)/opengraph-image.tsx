import { ImageResponse } from "next/og";
import { getT } from "@/lib/i18n";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export default async function Image() {
  const t = await getT();
  return new ImageResponse(
    <div
      style={{
        background: "#23211E",
        color: "#fff",
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        padding: 80,
        fontFamily: "sans-serif",
      }}
    >
      <div style={{ fontSize: 40, color: "#D4B262" }}>{t("nav.brand")}</div>
      <div style={{ fontSize: 72, fontWeight: 800 }}>
        {t("landing.hero.title")}
      </div>
      <div style={{ fontSize: 28 }}>{t("landing.hero.subtitle")}</div>
    </div>,
    size,
  );
}
