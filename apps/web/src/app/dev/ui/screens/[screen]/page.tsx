import { notFound } from "next/navigation";
import { DemoScreen, type ScreenName } from "../../../../../ui/demo-screens";
const screens: ScreenName[] = [
  "landing",
  "browse",
  "workroom",
  "pay",
  "wallet",
];
export default async function ScreenPage({
  params,
}: {
  params: Promise<{ screen: string }>;
}) {
  const { screen } = await params;
  if (!screens.includes(screen as ScreenName)) notFound();
  return <DemoScreen screen={screen as ScreenName} />;
}
