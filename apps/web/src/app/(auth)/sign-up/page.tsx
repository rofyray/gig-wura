import { AuthForm } from "@/components/auth/AuthForm";
import { safeServiceContinuation } from "@/components/auth/continuation";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  return (
    <AuthForm
      signup
      returnTo={safeServiceContinuation((await searchParams).next)}
    />
  );
}
