"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { SettingsRow, SettingsSection } from "@/components/SettingsSection";
import { Switch } from "@/components/ui/switch";
import { useLanguage } from "@/hooks/use-translation";
import { getAppSettings, setAppSetting, type AppSettings } from "@/lib/desktop-app";

const ROWS = ["autostart", "closeToTray", "notifications"] as const;

/** What the desktop app does on this computer. Nothing in a browser or in an app too old to ask. */
export function AppSettingsCard() {
  const { t } = useLanguage();
  const s = t.settings.app;
  const [settings, setSettings] = useState<AppSettings | null>(null);

  useEffect(() => {
    void getAppSettings().then(setSettings);
  }, []);

  if (!settings) return null;

  const change = async (row: (typeof ROWS)[number], on: boolean) => {
    setSettings({ ...settings, [row]: on });
    try {
      await setAppSetting(row, on);
    } catch {
      toast.error(t.settings.updateSettingsError);
      setSettings(await getAppSettings());
    }
  };

  return (
    <SettingsSection id="app" title={s.title} hint={s.version.replace("{version}", settings.version)}>
      {ROWS.map((row) => {
        const on = settings[row];
        return on === null ? null : (
          <SettingsRow key={row} label={s[row]} hint={s.hints[row]}>
            <Switch aria-label={s[row]} checked={on} onCheckedChange={(v) => change(row, v)} />
          </SettingsRow>
        );
      })}
    </SettingsSection>
  );
}
