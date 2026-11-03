import { PolicyPage, policyMetadata } from "../_components/PolicyPage";
export async function generateMetadata() {
  return policyMetadata("legal.privacy", "/legal/privacy");
}
export default function Page() {
  return (
    <PolicyPage
      titleKey="legal.privacy"
      sectionPrefix="legal.pilot.privacy"
      sections={["data", "identity", "retention", "controller"]}
    />
  );
}
