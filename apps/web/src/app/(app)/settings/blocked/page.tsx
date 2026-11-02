import { redirect } from "next/navigation";
import { getSessionUser } from "@/server/auth/session";
import { listBlockedUsers } from "@gigwura/server/trust/index";
import { trustActions } from "@/server/trust/bindings";
import { BlockedUsers } from "@/components/trust/BlockedUsers";
export default async function BlockedPage() {
  const user = await getSessionUser();
  if (!user) redirect("/sign-in");
  if (user.status !== "active") redirect("/account/suspended");
  return (
    <main className="gw-trust-page">
      <BlockedUsers
        users={await listBlockedUsers(user.id)}
        actions={trustActions}
      />
    </main>
  );
}
