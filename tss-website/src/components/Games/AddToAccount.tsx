"use client";

import { useState } from "react";
import { usePathname } from "next/navigation";
import { Loader2, Plus } from "lucide-react";
import Link from "@/components/locale-link";
import { Button } from "@/components/ui/button";
import type { useAccountGames } from "@/hooks/use-account-games";
import { useLanguage } from "@/hooks/use-translation";
import { loginHref } from "@/lib/safe-next";

interface AddToAccountProps {
  gameId: number;
  account: ReturnType<typeof useAccountGames>;
  className: string;
}

/** The step before installing: puts the game on the player's account. */
export function AddToAccount({ gameId, account, className }: AddToAccountProps) {
  const { t } = useLanguage();
  const pathname = usePathname();
  const [adding, setAdding] = useState(false);
  const [failed, setFailed] = useState(false);

  if (account.status === "signed-out") {
    return (
      <Button asChild className={className}>
        <Link href={loginHref(pathname)}>{t.compGameInstall.loginToAdd}</Link>
      </Button>
    );
  }

  const onAdd = async () => {
    setAdding(true);
    setFailed(false);
    const ok = await account.add(gameId);
    setAdding(false);
    setFailed(!ok);
  };

  const busy = adding || account.status === "loading";
  return (
    <div className="space-y-2">
      <Button onClick={onAdd} disabled={busy} className={className}>
        {busy ? <Loader2 size={18} className="mr-2 animate-spin" /> : <Plus size={18} className="mr-2" />}
        {t.compGameInstall.addToAccount}
      </Button>
      {failed && <p role="alert" className="text-sm text-red-700 dark:text-red-400">{t.compGameInstall.addFailed}</p>}
    </div>
  );
}
