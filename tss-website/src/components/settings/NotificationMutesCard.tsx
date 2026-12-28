"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { useLanguage } from "@/hooks/use-translation";
import { supabase } from "@/lib/supabase";
import { SettingsRow, SettingsSection } from "@/components/SettingsSection";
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
    <SettingsSection id="notifications" title={s.notifications} hint={s.notificationsHint}>
      {KINDS.map(([kind, label]) => (
        <SettingsRow key={kind} label={s[label]}>
          <Switch
            aria-label={s[label]}
            checked={!muted.includes(kind)}
            onCheckedChange={(v) => toggle(kind, v)}
            disabled={saving}
          />
        </SettingsRow>
      ))}
    </SettingsSection>
  );
}
