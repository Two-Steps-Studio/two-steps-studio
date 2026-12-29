import { useEffect } from "react";
import { useAuth } from "@/hooks/use-auth";
import { useLanguage } from "@/hooks/use-translation";
import { notifyFromApp } from "@/lib/desktop-app";
import { withLocale } from "@/lib/i18n";
import { describeNotification, readNotifications } from "@/lib/notifications";
import { getProfileId } from "@/lib/profile-id";
import { supabase } from "@/lib/supabase";

const EVERY = 5 * 60_000;
/** More than this in five minutes is told as "many", not counted. */
const MOST = 20;
const SEEN_KEY = "tss-app-notified";

/**
 * In the desktop app, while its window is hidden or minimized: what is new on
 * the site arrives as a Windows notification. Asks every five minutes and only
 * then, as with the window in front the bell in the header does the job.
 */
export function useAppNotifications() {
  const { user } = useAuth();
  const { messages, language } = useLanguage();
  const inbox = messages.inbox;
  const recipient = user ? getProfileId(user) : null;

  useEffect(() => {
    if (!supabase || !recipient) return;
    const client = supabase;
    // In localStorage: after a night with the computer off, the first check
    // tells what came meanwhile.
    const key = `${SEEN_KEY}:${recipient}`;
    const seenUntil = (time: string) => localStorage.setItem(key, time);
    const seenNow = () => seenUntil(new Date().toISOString());

    const check = async () => {
      if (!document.hidden) return seenNow();
      const unreadSince = localStorage.getItem(key);
      if (!unreadSince) return seenNow();
      const fresh = await readNotifications(client, recipient, { limit: MOST, unreadSince }).catch(() => []);
      if (!fresh.length) return;
      seenUntil(fresh[0].created_at);
      const one = fresh.length === 1 ? describeNotification(fresh[0], inbox, language) : null;
      const count = fresh.length === MOST ? `${MOST}+` : String(fresh.length);
      await notifyFromApp(
        one?.text ?? inbox.newCount.replace("{n}", count),
        (one && fresh[0].data.excerpt) ?? "",
        withLocale(one?.href ?? "/notifications", language)
      );
    };
    // Going away: everything up to now was on the screen.
    const onHide = () => {
      if (document.hidden) seenNow();
    };
    void check();
    const timer = setInterval(check, EVERY);
    document.addEventListener("visibilitychange", onHide);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onHide);
    };
  }, [recipient, inbox, language]);
}
