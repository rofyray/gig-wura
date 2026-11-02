import type { Metadata } from "next";
import { Figtree } from "next/font/google";
import { headers } from "next/headers";
import { NextIntlClientProvider } from "next-intl";
import { getMessages } from "next-intl/server";
import { SaveDataProvider } from "../hooks/SaveDataProvider";
import "./globals.css";
const figtree = Figtree({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-figtree",
});
export const metadata: Metadata = {
  title: "GigWura",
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
            {children}
          </SaveDataProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
