"use client";

import Link from "@/components/locale-link";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/use-auth";
import { useLanguage } from "@/hooks/use-translation";

/** "Join us" for a guest; somebody signed in goes to the community instead.
 *  On phones it is the only button here (the app is for computers), so it is
 *  filled there. */
export function JoinButton() {
  const { t } = useLanguage();
  const { user } = useAuth();
  return (
    <Button
      asChild
      size="lg"
      variant="outline"
      className="pointer-coarse:border-transparent pointer-coarse:bg-primary pointer-coarse:text-primary-foreground"
    >
      <Link href={user ? "/community" : "/registration"}>{user ? t.discoverHero.ctaCommunity : t.discoverHero.ctaJoin}</Link>
    </Button>
  );
}
