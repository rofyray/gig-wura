export const payLinks = {
  home: "/dashboard",
  explore: "/browse",
  jobs: "/jobs",
  messages: "/messages",
  contracts: "/contracts",
  wallet: "/wallet",
  account: "/settings",
};
export function paymentDate(date: Date | string) {
  return new Intl.DateTimeFormat("en-GH", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Africa/Accra",
  }).format(new Date(date));
}
