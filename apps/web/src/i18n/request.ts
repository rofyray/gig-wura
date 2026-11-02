import { getRequestConfig } from "next-intl/server";
export default getRequestConfig(async () => ({
  locale: "en-GH",
  timeZone: "Africa/Accra",
  messages: (await import("../../messages/en-GH.json")).default,
}));
