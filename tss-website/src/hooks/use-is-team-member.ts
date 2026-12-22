"use client";

import { useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { getProfileId } from "@/lib/profile-id";
import { supabase } from "@/lib/supabase";
import { sharedCache } from "@/lib/shared-cache";

/**
 * Whether the signed-in person is in any team (add-team-hub.sql) or is an
 * ADMIN/OWNER, who sees every team (teams-data.ts), so the header shows the
 * way to /team to them only. RLS shows their own rows; false for guests.
 */
export function useIsTeamMember(user: User | null): boolean {
  const [member, setMember] = useState(false);

  useEffect(() => {
    if (!user || !supabase) return;
    const client = supabase;
    const profileId = getProfileId(user);
    let cancelled = false;
    // Both headers use this hook at once, so they share one check. The admin
    // check costs several queries and only runs for people without a team.
    sharedCache(`team-member:${profileId}`, 5 * 60_000, async () => {
      const { data } = await client.from("team_members").select("team_id").eq("profile_id", profileId).limit(1);
      if (data?.length) return true;
      // ADMIN/OWNER get the way in without being in a team.
      const res = await fetch("/api/admin/auth");
      return res.ok && (await res.json())?.isAdmin === true;
    }).then((visible) => {
      if (visible && !cancelled) setMember(true);
    }, () => {});
    return () => {
      cancelled = true;
    };
  }, [user]);

  return !!user && member;
}
