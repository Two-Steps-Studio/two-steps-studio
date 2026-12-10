"use client";

import { useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { getProfileId } from "@/lib/profile-id";
import { supabase } from "@/lib/supabase";

/**
 * Whether the signed-in person is in any team (add-team-hub.sql) or is an
 * ADMIN/OWNER, who sees every team (teams-data.ts), so the header shows the
 * way to /team to them only. RLS shows their own rows; false for guests.
 */
export function useIsTeamMember(user: User | null): boolean {
  const [member, setMember] = useState(false);

  useEffect(() => {
    if (!user || !supabase) return;
    let cancelled = false;
    const show = (visible: boolean) => {
      if (visible && !cancelled) setMember(true);
    };
    supabase
      .from("team_members")
      .select("team_id")
      .eq("profile_id", getProfileId(user))
      .limit(1)
      .then(({ data }) => show((data ?? []).length > 0), () => {});
    // ADMIN/OWNER get the way in without being in a team.
    fetch("/api/admin/auth")
      .then((res) => (res.ok ? res.json() : null))
      .then((body) => show(body?.isAdmin === true), () => {});
    return () => {
      cancelled = true;
    };
  }, [user]);

  return !!user && member;
}
