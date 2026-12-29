"use client";

import { useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { loginHref } from "@/lib/safe-next";
import Link from "@/components/locale-link";
import { Button } from "@/components/ui/button";
import { describeDbError } from "@/lib/db-error";
import { useTranslation } from "@/hooks/use-translation";
import { supabase } from "@/lib/supabase";
import { writeErrorText } from "./errors";

type Props = {
  target: { profileId: string } | { projectId: string };
  initialFollowing: boolean;
  initialCount: number;
  signedIn: boolean;
  /** Where the page has a stronger thing to do, such as playing the game. */
  quiet?: boolean;
};

export function FollowButton({ target, initialFollowing, initialCount, signedIn, quiet }: Props) {
  const { t } = useTranslation();
  const tc = t.community;
  const [following, setFollowing] = useState(initialFollowing);
  const [count, setCount] = useState(initialCount);
  const pathname = usePathname();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const row: { profile_id?: string; project_id?: string } = "profileId" in target ? { profile_id: target.profileId } : { project_id: target.projectId };

  const toggle = async () => {
    if (!supabase || busy) return;
    setBusy(true);
    setError(null);
    const { error: err } = following
      ? await supabase.from("follows").delete().match(row)
      : await supabase.from("follows").insert(row);
    // 23505: already followed (another tab, or the page was out of date).
    const already = !following && err?.code === "23505";
    if (err && !already) {
      console.error("[community] follow failed:", describeDbError(err));
      setError(writeErrorText(err, tc));
    } else {
      if (!already) setCount((c) => c + (following ? -1 : 1));
      setFollowing(!following);
      router.refresh(); // or going back shows the page as it was before the click
    }
    setBusy(false);
  };

  return (
    <div className="flex flex-wrap items-center gap-3">
      {signedIn ? (
        <Button variant={following || quiet ? "outline" : "default"} onClick={toggle} disabled={busy} aria-pressed={following}>
          {following ? tc.unfollow : tc.follow}
        </Button>
      ) : (
        <Button asChild variant={quiet ? "outline" : "default"}>
          <Link href={loginHref(pathname)}>{tc.follow}</Link>
        </Button>
      )}
      {count > 0 && <span className="text-sm text-muted-foreground">{tc.followers.replace("{count}", String(count))}</span>}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    </div>
  );
}
