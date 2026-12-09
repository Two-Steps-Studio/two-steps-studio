"use client";

import { useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { getProfileId } from "@/lib/profile-id";
import { supabase } from "@/lib/supabase";

/**
 * Whether the signed-in person is in any team (add-team-hub.sql), so the
 * header shows the way to /team to members only. RLS shows their own rows;
 * false for guests and before the migration runs.
 */
export function useIsTeamMember(user: User | null): boolean {
  const [member, setMember] = useState(false);

  useEffect(() => {
    if (!user || !supabase) return;
    let cancelled = false;
    supabase
      .from("team_members")
      .select("team_id")
      .eq("profile_id", getProfileId(user))
      .limit(1)
      .then(({ data }) => {
        if (!cancelled) setMember((data ?? []).length > 0);
      });
    return () => {
      cancelled = true;
    };
  }, [user]);

  return !!user && member;
}
