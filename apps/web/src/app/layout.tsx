import type { Metadata } from "next";
import localFont from "next/font/local";
import { headers } from "next/headers";
import { NextIntlClientProvider } from "next-intl";
import { getMessages } from "next-intl/server";
import { SaveDataProvider } from "../hooks/SaveDataProvider";
import { RegisterServiceWorker } from "../hooks/RegisterServiceWorker";
import "./globals.css";
const figtree = localFont({
  src: "../ui/fonts/figtree-latin.woff2",
  weight: "300 900",
  style: "normal",
  display: "swap",
  variable: "--font-figtree",
});
export const metadata: Metadata = {
  title: "GigWura",
  metadataBase: new URL(process.env.APP_BASE_URL ?? "http://localhost:3000"),
  manifest: "/manifest.webmanifest",
  icons: { icon: "/icon.svg" },
};
export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const requestHeaders = await headers(); // Nonce-bearing pages must render per request.
  return (
    <html lang="en-GH">
      <body className={figtree.variable}>
        <NextIntlClientProvider
          locale="en-GH"
          timeZone="Africa/Accra"
          messages={await getMessages()}
        >
          <SaveDataProvider enabled={requestHeaders.get("save-data") === "on"}>
            <RegisterServiceWorker />
            {children}
          </SaveDataProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
