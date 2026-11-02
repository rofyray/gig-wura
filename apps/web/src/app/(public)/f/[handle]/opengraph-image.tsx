import { ImageResponse } from "next/og";
import { getPublicProfile } from "@/server/users/publicProfile";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export default async function Image({
  params,
}: {
  params: Promise<{ handle: string }>;
}) {
  const p = await getPublicProfile((await params).handle);
  return new ImageResponse(
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        width: "100%",
        height: "100%",
        background: "#F1EEE7",
        color: "#23211E",
        padding: 80,
        fontFamily: "sans-serif",
      }}
    >
      <div style={{ display: "flex", fontSize: 32 }}>GigWura</div>
      <div
        style={{
          display: "flex",
          fontSize: 72,
          fontWeight: 800,
          marginTop: 48,
        }}
      >
        {p.display_name}
      </div>
      <div style={{ display: "flex", fontSize: 38, marginTop: 24 }}>
        {p.headline}
      </div>
      <div style={{ display: "flex", fontSize: 26, marginTop: 32 }}>
        gigwura.com/f/{p.handle}
      </div>
    </div>,
    size,
  );
}
