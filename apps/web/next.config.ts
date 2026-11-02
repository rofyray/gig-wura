import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";
import { withSentryConfig } from "@sentry/nextjs";
const config: NextConfig = {
  experimental: { authInterrupts: true },
  logging: {
    serverFunctions: false,
    browserToTerminal: false,
    incomingRequests: false,
  },
  transpilePackages: ["@gigwura/shared", "@gigwura/server", "@gigwura/db"],
  poweredByHeader: false,
  headers() {
    return Promise.resolve([
      {
        source: "/sw.js",
        headers: [
          {
            key: "Cache-Control",
            value: "no-cache, no-store, must-revalidate",
          },
          { key: "Service-Worker-Allowed", value: "/" },
          {
            key: "Content-Security-Policy",
            value: "default-src 'self'; script-src 'self'",
          },
        ],
      },
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(self), microphone=(), geolocation=()",
          },
        ],
      },
      {
        source: "/onboarding/verify",
        headers: [
          {
            key: "Permissions-Policy",
            value:
              'camera=(self "https://cdn.usesmileid.com"), microphone=(), geolocation=()',
          },
        ],
      },
      {
        source: "/api/data-export/:path*",
        headers: [{ key: "Referrer-Policy", value: "no-referrer" }],
      },
      {
        source: "/auth/callback",
        headers: [{ key: "Referrer-Policy", value: "no-referrer" }],
      },
    ]);
  },
};
export default withSentryConfig(
  createNextIntlPlugin("./src/i18n/request.ts")(config),
  {
    telemetry: false,
    sourcemaps: { disable: true },
    silent: true,
  },
);
