import { PolicyPage, policyMetadata } from "../legal/_components/PolicyPage";
export async function generateMetadata() {
  return policyMetadata("legal.pilot.securepay", "/how-securepay-works");
}
export default function Page() {
  return (
    <PolicyPage
      titleKey="legal.pilot.securepay"
      sectionPrefix="legal.pilot.securepay"
      sections={["fund", "review", "release"]}
    />
  );
}
