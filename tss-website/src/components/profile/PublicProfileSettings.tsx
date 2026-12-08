"use client";

import { useEffect, useState } from "react";
import Link from "@/components/locale-link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useTranslation } from "@/hooks/use-translation";
import { supabase } from "@/lib/supabase";
import { ISLANDS, type Island } from "@/lib/projects";

type Settings = {
  handle: string;
  profile_island: Island;
  show_projects: boolean;
  show_achievements: boolean;
  show_stats: boolean;
};

const HANDLE_RE = /^[a-z0-9_]{3,30}$/;

/** Own-profile card for /u/<handle>: the name in the address, banner island, what is shown. */
export function PublicProfileSettings({ profileId }: { profileId: string }) {
  const { t } = useTranslation();
  const tp = t.publicProfile;
  const [settings, setSettings] = useState<Settings | null>(null);
  const [savedHandle, setSavedHandle] = useState<string | null>(null);
  const [status, setStatus] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!supabase) return;
    let cancelled = false;
    supabase
      .from("profiles")
      .select("handle, profile_island, show_projects, show_achievements, show_stats")
      .eq("id", profileId)
      .maybeSingle()
      .then(({ data }) => {
        if (cancelled || !data) return;
        setSettings(data as Settings);
        setSavedHandle(data.handle as string);
      });
    return () => {
      cancelled = true;
    };
  }, [profileId]);

  // Columns missing until add-profile-handles.sql runs: show nothing.
  if (!settings) return null;

  const update = <K extends keyof Settings>(key: K, value: Settings[K]) => {
    setStatus(null);
    setSettings({ ...settings, [key]: value });
  };

  const save = async () => {
    if (!supabase) return;
    if (!HANDLE_RE.test(settings.handle)) {
      setStatus({ kind: "error", text: tp.invalid });
      return;
    }
    setSaving(true);
    const { error } = await supabase.from("profiles").update(settings).eq("id", profileId).select("id").single();
    setSaving(false);
    if (error) {
      // 23505 = unique_violation on profiles_handle_key.
      setStatus({ kind: "error", text: error.code === "23505" ? tp.taken : tp.error });
      return;
    }
    setSavedHandle(settings.handle);
    setStatus({ kind: "ok", text: tp.saved });
  };

  return (
    <div className="flex flex-col gap-5">
      <p className="text-sm text-muted-foreground">{tp.settingsLead}</p>

      <div className="flex flex-col gap-2">
        <Label htmlFor="profile-handle">{tp.handle}</Label>
        <div className="flex items-center gap-2">
          <span className="text-sm text-muted-foreground">/u/</span>
          <Input
            id="profile-handle"
            value={settings.handle}
            onChange={(e) => update("handle", e.target.value.toLowerCase())}
            maxLength={30}
            autoComplete="off"
            aria-describedby="profile-handle-hint"
          />
        </div>
        <p id="profile-handle-hint" className="text-xs text-muted-foreground">{tp.handleHint}</p>
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="profile-island">{tp.island}</Label>
        <select
          id="profile-island"
          value={settings.profile_island}
          onChange={(e) => update("profile_island", e.target.value as Island)}
          className="h-10 rounded-md border border-[var(--border-color)] bg-[var(--card-bg)] px-3 text-sm"
        >
          {ISLANDS.map((island) => (
            <option key={island} value={island}>
              {t.islandPage[island].title}
            </option>
          ))}
        </select>
      </div>

      {(["show_projects", "show_achievements", "show_stats"] as const).map((key) => {
        const label = { show_projects: tp.showProjects, show_achievements: tp.showAchievements, show_stats: tp.showStats }[key];
        return (
          <div key={key} className="flex items-center justify-between gap-4">
            <Label htmlFor={`profile-${key}`}>{label}</Label>
            <Switch id={`profile-${key}`} checked={settings[key]} onCheckedChange={(v) => update(key, v)} />
          </div>
        );
      })}

      <div className="flex flex-wrap items-center gap-3">
        <Button onClick={save} disabled={saving}>
          {tp.save}
        </Button>
        {savedHandle && (
          <Link href={`/u/${savedHandle}`} className="text-sm font-semibold text-ocean-ink hover:underline">
            {tp.view}
          </Link>
        )}
        {status && (
          <p role="status" className={status.kind === "ok" ? "text-sm text-status-released" : "text-sm text-destructive"}>
            {status.text}
          </p>
        )}
      </div>
    </div>
  );
}
