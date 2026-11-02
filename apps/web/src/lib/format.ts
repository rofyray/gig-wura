export { formatGHS } from "@gigwura/shared/money";
export const formatDate = (value: Date | string) =>
  new Intl.DateTimeFormat("en-GH", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Africa/Accra",
  }).format(new Date(value));
