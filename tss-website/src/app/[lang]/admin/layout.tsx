import type { ReactNode } from "react";
import AdminNav from "@/components/admin/AdminNav";
import { requireAuth, requireRole, isAuthError } from "@/lib/auth-helpers";
import { ledTeamIds } from "@/lib/team-access-server";

// Every admin page checks its own access (page + API); the menu is only
// drawn for staff and team leads (who see just the panels open to them), so
// a visitor who is refused does not see the panel list.
export default async function AdminLayout({ children }: { children: ReactNode }) {
  const auth = await requireAuth();
  if (isAuthError(auth)) return children;
  const staff = requireRole(auth, "MODERATOR") === null;
  const lead = !staff && (await ledTeamIds(auth.profile?.id)).length > 0;
  if (!staff && !lead) return children;

  return (
    <div className="mx-auto grid max-w-6xl grid-cols-[minmax(0,1fr)] gap-4 px-4 pt-6 lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-8">
      <AdminNav leadOnly={lead} />
      <div className="min-w-0">{children}</div>
    </div>
  );
}
