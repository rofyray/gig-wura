import { PolicyPage, policyMetadata } from "../_components/PolicyPage";
export async function generateMetadata() {
  return policyMetadata("legal.refunds", "/legal/refunds");
}
export default function Page() {
  return (
    <PolicyPage
      titleKey="legal.refunds"
      sectionPrefix="legal.pilot.refunds"
      sections={["requests", "response", "timing"]}
    />
  );
}
