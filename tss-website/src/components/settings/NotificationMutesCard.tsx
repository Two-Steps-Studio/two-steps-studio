"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { useLanguage } from "@/hooks/use-translation";
import { supabase } from "@/lib/supabase";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";

// Kinds a person may turn off; moderation notices always arrive (the
// profiles_notifications_muted_kinds CHECK in add-notification-mutes.sql).
const KINDS = [
  ["comment", "notifComments"],
  ["reaction", "notifReactions"],
  ["follow", "notifFollows"],
  ["invite", "notifInvites"],
] as const;
type Kind = (typeof KINDS)[number][0];

// The switches write profiles.notifications_muted directly (column GRANT +
// own-row policy); notify() skips muted kinds. Hidden until the column
// exists on the live database or when the profile can't be read.
export function NotificationMutesCard() {
  const { t } = useLanguage();
  const s = t.settings;
  const [profileId, setProfileId] = useState<string | null>(null);
  const [muted, setMuted] = useState<Kind[] | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    (async () => {
      if (!supabase) return;
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      // profiles.id is the Discord snowflake, not the Supabase Auth UUID.
      const id = (user.user_metadata as { provider_id?: string })?.provider_id || user.id;
      const { data, error } = await supabase
        .from("profiles").select("notifications_muted").eq("id", id).maybeSingle();
      if (error || !data) return;
      setProfileId(id);
      setMuted((data.notifications_muted ?? []) as Kind[]);
    })();
  }, []);

  if (!supabase || !profileId || !muted) return null;

  const toggle = async (kind: Kind, on: boolean) => {
    const next = on ? muted.filter((k) => k !== kind) : [...muted, kind];
    setSaving(true);
    const { data, error } = await supabase!
      .from("profiles").update({ notifications_muted: next }).eq("id", profileId).select("id");
    setSaving(false);
    if (error || !data?.length) {
      toast.error(s.updateSettingsError);
      return;
    }
    setMuted(next);
  };

  return (
    <Card id="notifications" className="scroll-mt-24 rounded-xl glass bg-white/0 dark:bg-black/40 border-2 border-[var(--color-general)]/30">
      <CardHeader>
        <CardTitle className="text-[var(--text)]">{s.notifications}</CardTitle>
        <p className="text-sm text-[var(--text-muted)]">{s.notificationsHint}</p>
      </CardHeader>
      <CardContent className="space-y-3">
        {KINDS.map(([kind, label]) => (
          <div key={kind} className="flex items-center justify-between px-4 py-3 rounded-xl bg-[var(--bg)]/50">
            <div className="font-medium">{s[label]}</div>
            <Switch
              aria-label={s[label]}
              checked={!muted.includes(kind)}
              onCheckedChange={(v) => toggle(kind, v)}
              disabled={saving}
            />
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
