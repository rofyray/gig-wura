import { PolicyPage, policyMetadata } from "../_components/PolicyPage";
export async function generateMetadata() {
  return policyMetadata("legal.guidelines", "/legal/guidelines");
}
export default function Page() {
  return (
    <PolicyPage
      titleKey="legal.guidelines"
      sectionPrefix="legal.pilot.guidelines"
      sections={["conduct", "prohibited", "report"]}
    />
  );
}
