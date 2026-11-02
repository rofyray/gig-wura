import { Figtree } from "next/font/google";
import { notFound } from "next/navigation";
const figtree = Figtree({
  subsets: ["latin"],
  weight: "variable",
  display: "swap",
  variable: "--font-figtree",
});
export default function UiLayout({ children }: { children: React.ReactNode }) {
  if (process.env.NODE_ENV === "production") notFound();
  return <div className={`${figtree.variable} gw-dev-ui`}>{children}</div>;
}
