import { createClient } from "@/lib/supabase-server";
import { getViewerId } from "@/lib/community-data";
import { describeDbError } from "@/lib/db-error";
import { readNotifications, type Notification } from "@/lib/notifications";

/** The signed-in person's notifications. */
export async function listNotifications(): Promise<Notification[]> {
  const viewerId = await getViewerId();
  if (!viewerId) return [];
  const supabase = await createClient();
  try {
    return await readNotifications(supabase, viewerId, { limit: 60 });
  } catch (error) {
    console.error("[notifications] list failed:", describeDbError(error));
    throw error; // the error page, not "nothing new"
  }
}
