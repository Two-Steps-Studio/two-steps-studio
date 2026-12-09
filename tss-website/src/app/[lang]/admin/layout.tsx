import type { ReactNode } from "react";
import AdminNav from "@/components/admin/AdminNav";
import { requireAuth, requireRole, isAuthError } from "@/lib/auth-helpers";

// Every admin page checks its own access (page + API); the menu is only
// drawn for staff, so a visitor who is refused does not see the panel list.
export default async function AdminLayout({ children }: { children: ReactNode }) {
  const auth = await requireAuth();
  const staff = !isAuthError(auth) && requireRole(auth, "MODERATOR") === null;
  if (!staff) return children;

  return (
    <div className="mx-auto grid max-w-6xl grid-cols-[minmax(0,1fr)] gap-4 px-4 pt-6 lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-8">
      <AdminNav />
      <div className="min-w-0">{children}</div>
    </div>
  );
}
