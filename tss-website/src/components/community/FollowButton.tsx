"use client";

import { useState } from "react";
import { usePathname } from "next/navigation";
import { loginHref } from "@/lib/safe-next";
import Link from "@/components/locale-link";
import { Button } from "@/components/ui/button";
import { useTranslation } from "@/hooks/use-translation";
import { supabase } from "@/lib/supabase";

type Props = {
  target: { profileId: string } | { projectId: string };
  initialFollowing: boolean;
  initialCount: number;
  signedIn: boolean;
};

export function FollowButton({ target, initialFollowing, initialCount, signedIn }: Props) {
  const { t } = useTranslation();
  const tc = t.community;
  const [following, setFollowing] = useState(initialFollowing);
  const [count, setCount] = useState(initialCount);
  const pathname = usePathname();
  const [busy, setBusy] = useState(false);
  const row: { profile_id?: string; project_id?: string } = "profileId" in target ? { profile_id: target.profileId } : { project_id: target.projectId };

  const toggle = async () => {
    if (!supabase || busy) return;
    setBusy(true);
    const { error } = following
      ? await supabase.from("follows").delete().match(row)
      : await supabase.from("follows").insert(row);
    if (!error) {
      setCount((c) => c + (following ? -1 : 1));
      setFollowing(!following);
    }
    setBusy(false);
  };

  return (
    <div className="flex items-center gap-3">
      {signedIn ? (
        <Button variant={following ? "outline" : "default"} onClick={toggle} disabled={busy} aria-pressed={following}>
          {following ? tc.unfollow : tc.follow}
        </Button>
      ) : (
        <Button asChild variant="default">
          <Link href={loginHref(pathname)}>{tc.follow}</Link>
        </Button>
      )}
      {count > 0 && <span className="text-sm text-muted-foreground">{tc.followers.replace("{count}", String(count))}</span>}
    </div>
  );
}
