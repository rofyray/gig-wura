import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";
import { withSentryConfig } from "@sentry/nextjs";
const config: NextConfig = {
  transpilePackages: ["@gigwura/shared", "@gigwura/server", "@gigwura/db"],
  poweredByHeader: false,
  headers() {
    return Promise.resolve([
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
