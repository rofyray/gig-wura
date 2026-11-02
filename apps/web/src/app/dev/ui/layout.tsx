import { notFound } from "next/navigation";
export default function UiLayout({ children }: { children: React.ReactNode }) {
  if (process.env.NODE_ENV === "production") notFound();
  return <div className="gw-dev-ui">{children}</div>;
}
