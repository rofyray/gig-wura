import type { Metadata } from "next";
import { headers } from "next/headers";
import { NextIntlClientProvider } from "next-intl";
import { getMessages } from "next-intl/server";
import "./globals.css";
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
  await headers(); // Nonce-bearing pages must render per request.
  return (
    <html lang="en-GH">
      <body>
        <NextIntlClientProvider
          locale="en-GH"
          timeZone="Africa/Accra"
          messages={await getMessages()}
        >
          {children}
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
