"use client";

import { useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { getProfileId } from "@/lib/profile-id";
import { supabase } from "@/lib/supabase";
import { sharedCache } from "@/lib/shared-cache";

/** Event the notifications page sends after marking everything read. */
export const UNREAD_EVENT = "notifications:count";

/**
 * Unread notifications of the signed-in person (add-notifications.sql),
 * refreshed when the tab regains focus and when the notifications page
 * reports a new count. 0 for guests and before the migration runs.
 */
export function useUnreadNotifications(user: User | null): number {
  const [count, setCount] = useState(0);

  useEffect(() => {
    if (!user || !supabase) return;
    const client = supabase;
    const recipient = getProfileId(user);
    let cancelled = false;
    // Both headers use this hook at once, so they share one query.
    const load = () =>
      sharedCache(`unread:${recipient}`, 2_000, async () => {
        const { count: n, error } = await client
          .from("notifications")
          .select("id", { count: "exact", head: true })
          .eq("recipient_id", recipient)
          .is("read_at", null);
        if (error) throw error;
        return n ?? 0;
      }).then((n) => {
        if (!cancelled) setCount(n);
      }, () => {});
    const onCount = (e: Event) => {
      const n = (e as CustomEvent<{ count?: number }>).detail?.count;
      if (typeof n === "number") setCount(n);
    };
    load();
    window.addEventListener("focus", load);
    window.addEventListener(UNREAD_EVENT, onCount);
    return () => {
      cancelled = true;
      window.removeEventListener("focus", load);
      window.removeEventListener(UNREAD_EVENT, onCount);
    };
  }, [user]);

  return user ? count : 0;
}
