import { AuthForm } from "@/components/auth/AuthForm";
import { safeAuthContinuation } from "@/components/auth/continuation";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  return (
    <AuthForm
      signup
      returnTo={safeAuthContinuation((await searchParams).next)}
    />
  );
}
