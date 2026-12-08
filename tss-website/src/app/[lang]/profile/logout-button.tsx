"use client";

import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/use-auth";
import { useLanguage } from "@/hooks/use-translation";
import { LogOut } from "lucide-react";

export default function LogoutButton() {
  const { signOut, loading } = useAuth();
  const { t } = useLanguage();
  return (
    <div className="flex items-center justify-between gap-4">
      <p className="text-sm text-[var(--text)]">{t.profile.logoutSessionsWarning}</p>
      <Button
        onClick={signOut}
        disabled={loading}
        className="rounded-2xl bg-red-600 hover:bg-red-700 text-white font-bold h-11 px-6"
      >
        <LogOut className="mr-2" size={16} />
        {t.profile.logout}
      </Button>
    </div>
  );
}
