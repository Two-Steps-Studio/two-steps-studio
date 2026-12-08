"use client";

import { useEffect } from "react";
import { UNREAD_EVENT } from "@/hooks/use-unread-notifications";
import { supabase } from "@/lib/supabase";

/**
 * Opening the page counts as reading: everything unread is marked read
 * once, and the bell in the header drops to 0. The list keeps showing what
 * was new on this visit.
 */
export function MarkAllRead({ recipientId, unread }: { recipientId: string; unread: number }) {
  useEffect(() => {
    if (!supabase || unread === 0) return;
    supabase
      .from("notifications")
      .update({ read_at: new Date().toISOString() })
      .eq("recipient_id", recipientId)
      .is("read_at", null)
      .then(({ error }) => {
        if (!error) window.dispatchEvent(new CustomEvent(UNREAD_EVENT, { detail: { count: 0 } }));
      });
  }, [recipientId, unread]);
  return null;
}
