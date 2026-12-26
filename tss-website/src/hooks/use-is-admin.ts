"use client";

import { useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { getProfileId } from "@/lib/profile-id";
import { sharedCache } from "@/lib/shared-cache";

/** ADMIN/OWNER check, once per 5 minutes for everything on the page that asks. */
export function loadIsAdmin(profileId: string): Promise<boolean> {
  return sharedCache(`is-admin:${profileId}`, 5 * 60_000, async () => {
    const res = await fetch("/api/admin/auth");
    if (!res.ok) throw new Error(`admin check failed: ${res.status}`);
    return (await res.json())?.isAdmin === true;
  });
}

/**
 * Whether to show the way to /admin. Only hides the link: the panel and its
 * API check access themselves.
 */
export function useIsAdmin(user: User | null): boolean {
  const profileId = user ? getProfileId(user) : null;
  // The id, not a flag: the menu stays mounted when someone else signs in.
  const [adminId, setAdminId] = useState<string | null>(null);

  useEffect(() => {
    if (!profileId) return;
    let cancelled = false;
    loadIsAdmin(profileId).then((isAdmin) => {
      if (!cancelled) setAdminId(isAdmin ? profileId : null);
    }, () => {});
    return () => {
      cancelled = true;
    };
  }, [profileId]);

  return profileId !== null && adminId === profileId;
}
