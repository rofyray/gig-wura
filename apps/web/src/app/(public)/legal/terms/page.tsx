import { PolicyPage, policyMetadata } from "../_components/PolicyPage";
export async function generateMetadata() {
  return policyMetadata("legal.terms", "/legal/terms");
}
export default function Page() {
  return (
    <PolicyPage
      titleKey="legal.terms"
      sectionPrefix="legal.pilot.terms"
      sections={["accounts", "work", "problems"]}
    />
  );
}
