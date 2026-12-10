"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { useLanguage } from "@/hooks/use-translation";
import { supabase } from "@/lib/supabase";
import { Switch } from "@/components/ui/switch";

// Writes profiles.discord_avatar_sync directly (column GRANT + own-row
// policy, add-discord-avatar-sync.sql). The bot reads it before touching
// avatar_url. Hidden until the column exists on the live database.
export function DiscordAvatarSyncSwitch() {
  const { t } = useLanguage();
  const s = t.settings;
  const [profileId, setProfileId] = useState<string | null>(null);
  const [on, setOn] = useState<boolean | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    (async () => {
      if (!supabase) return;
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      // profiles.id is the Discord snowflake, not the Supabase Auth UUID.
      const id = (user.user_metadata as { provider_id?: string })?.provider_id || user.id;
      const { data, error } = await supabase
        .from("profiles").select("discord_avatar_sync").eq("id", id).maybeSingle();
      if (error || !data) return;
      setProfileId(id);
      setOn(Boolean(data.discord_avatar_sync));
    })();
  }, []);

  if (!supabase || !profileId || on === null) return null;

  const toggle = async (next: boolean) => {
    setSaving(true);
    const { data, error } = await supabase!
      .from("profiles").update({ discord_avatar_sync: next }).eq("id", profileId).select("id");
    setSaving(false);
    if (error || !data?.length) {
      toast.error(s.updateSettingsError);
      return;
    }
    setOn(next);
  };

  return (
    <div className="flex items-center justify-between gap-4 px-4 py-3 rounded-xl bg-[var(--bg)]/50">
      <div>
        <div className="font-medium">{s.discordAvatarSync}</div>
        <p className="text-sm text-[var(--text-muted)]">{s.discordAvatarSyncHint}</p>
      </div>
      <Switch aria-label={s.discordAvatarSync} checked={on} onCheckedChange={toggle} disabled={saving} />
    </div>
  );
}
