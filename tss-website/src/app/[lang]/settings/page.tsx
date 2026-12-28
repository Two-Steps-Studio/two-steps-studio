"use client";

import { askConfirm } from "@/components/ui/confirm";
import { toast } from "sonner";
import { useEffect, useState } from "react";
import { useLanguage } from "@/hooks/use-translation";
import { useIsDesktopApp } from "@/hooks/use-desktop";
import { useTheme } from "next-themes";
import { useMounted } from "@/hooks/use-mounted";
import { PageHeader } from "@/components/PageHeader";
import { SettingsRow, SettingsSection } from "@/components/SettingsSection";
import { Input } from "@/components/ui/input";
import { pillClass } from "@/lib/pill";
import type { Locale } from "@/lib/i18n";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { Sun, Moon, MonitorSmartphone, Link2, Unlink } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { setUiStorage } from "@/lib/storage";
import { getThemeSelectedClass, getThemeUnselectedClass } from "@/lib/theme-utilities";
import { DeleteAccountCard } from "@/components/settings/DeleteAccountCard";
import { NotificationMutesCard } from "@/components/settings/NotificationMutesCard";
import { DiscordAvatarSyncSwitch } from "@/components/settings/DiscordAvatarSyncSwitch";
import Image from "next/image";
import packageJson from "../../../../package.json";
import { getProfileId } from "@/lib/profile-id";

const discordLogo = (
  <div className="w-12 h-12 rounded-full bg-[#5865F2] flex items-center justify-center shrink-0">
    <Image src="/assets/Logo/Discord/discord_logo.svg" alt="" width={26} height={20} className="brightness-0 invert" />
  </div>
);

// Each language is named in itself, so it can be found from any other.
const LANGUAGE_NAMES: Record<Locale, string> = { pl: "Polski", en: "English" };

type Prefs = {
  animations: boolean;
  seasonal: boolean;
  snowSettle: boolean;
};

type CategoryVisibility = {
  games: boolean;
  records: boolean;
  dev: boolean;
};
type Integration = {
  provider: string;
  username: string;
  avatar: string;
  connected: boolean;
  connectedAt: string;
};

export default function SettingsPage() {
  const { t, language, setLanguage, availableLanguages } = useLanguage();
  const { theme: appearance, setTheme } = useTheme();
  // next-themes only knows the stored theme in the browser: on the server
  // (and during hydration) no option may look selected, or React reports
  // a hydration mismatch on aria-pressed and the classes.
  const mounted = useMounted();
  const [prefs, setPrefs] = useState<Prefs>(() => ({
    animations: true,
    seasonal: true,
    snowSettle: false,
  }));

  const [categoryVisibility, setCategoryVisibility] = useState<CategoryVisibility>({
    games: true,
    records: true,
    dev: true,
  });

  const [loadingSettings, setLoadingSettings] = useState(false);
  const [username, setUsername] = useState("");
  const [loadingUsername, setLoadingUsername] = useState(false);
  const [integrations, setIntegrations] = useState<Integration[]>([]);
  const [loadingIntegrations, setLoadingIntegrations] = useState(false);
  const isDesktopApp = useIsDesktopApp();

  // Discord's callback route comes back here with the outcome in the URL.
  useEffect(() => {
    const url = new URL(window.location.href);
    const error = url.searchParams.get("error");
    if (url.searchParams.get("success") === "discord_connected") toast.success(t.settings.discordConnected);
    else if (error === "discord_already_connected") toast.error(t.settings.discordTaken);
    else if (error) toast.error(t.settings.startConnectError);
    else return;
    // Once: a refresh should not repeat it.
    url.searchParams.delete("success");
    url.searchParams.delete("error");
    window.history.replaceState(window.history.state, "", url);
  }, [t]);

  // Component-level (not nested in the mount effect) so syncDiscord below
  // can actually call it -- it used to be declared only inside that
  // effect's closure, so calling it from here threw a ReferenceError at
  // runtime (the sync itself succeeded, but refreshing the list after it
  // always crashed into the catch block and showed an error instead).
  const loadIntegrations = async () => {
    try {
      const response = await fetch("/api/integrations");
      if (response.ok) {
        const data = await response.json();
        setIntegrations(data.integrations || []);
      }
    } catch (error) {
      console.error("Failed to load integrations:", error);
    }
  };

  useEffect(() => {
    const loadLocalStorage = (): Prefs => ({
      animations: localStorage.getItem("ui-animations") !== "off",
      seasonal: localStorage.getItem("ui-seasonal") !== "off",
      snowSettle: localStorage.getItem("ui-snow-settle") === "on",
    });

    // Load category visibility and project limits from API
    const loadUserSettings = async () => {
      try {
        const response = await fetch("/api/user/settings");
        if (response.ok) {
          const data = await response.json();
          setCategoryVisibility(data.visibility);
        }
      } catch (error) {
        console.error("Failed to load user settings:", error);
      }
    };

    // Load username from profile
    const loadUsername = async () => {
      if (!supabase) return;
      try {
        const { data: { user } } = await supabase.auth.getUser();
        if (user) {
          // profiles.id is the Discord snowflake, not the Supabase Auth UUID.
          const discordId = getProfileId(user);
          const { data: profile } = await supabase
            .from("profiles")
            .select("username")
            .eq("id", discordId)
            .maybeSingle();
          if (profile?.username) {
            setUsername(profile.username);
          }
        }
      } catch (error) {
        console.error("Failed to load username:", error);
      }
    };

    // This browser's own choice. It used to be overwritten by an old copy in
    // profiles.settings, which nothing writes any more, so switches jumped back.
    setPrefs(loadLocalStorage());

    (async () => {
      if (!supabase) return;
      const { data: { user } } = await supabase.auth.getUser().catch(() => ({ data: { user: null } }));
      if (!user) {
        return;
      }

      await Promise.all([loadUserSettings(), loadUsername(), loadIntegrations()]);
    })();
  }, []);

  // Prefs' field names (animations, seasonal) aren't the localStorage key
  // names (ui-animations, ui-seasonal); write only the one that changed.
  const UI_STORAGE_KEYS = {
    animations: "ui-animations",
    seasonal: "ui-seasonal",
    snowSettle: "ui-snow-settle",
  } as const;

  const setPref = async (key: keyof Prefs, value: boolean) => {
    setPrefs((prev) => ({ ...prev, [key]: value }));
    setUiStorage(UI_STORAGE_KEYS[key], value);
  };

  const setCategoryVisibilityPref = async (category: keyof CategoryVisibility, value: boolean) => {
    setLoadingSettings(true);
    try {
      const response = await fetch("/api/user/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ [`${category}_visible`]: value }),
      });
      if (response.ok) {
        setCategoryVisibility((prev) => ({ ...prev, [category]: value }));
        // Trigger custom event to notify Sidebar to refresh
        window.dispatchEvent(new CustomEvent('settings-updated', { detail: { category, value } }));
      } else {
        const errorData = await response.json();
        console.error("Failed to update category visibility:", errorData);
        toast.error(t.settings.updateSettingsError);
      }
    } catch (error) {
      console.error("Failed to update category visibility:", error);
      toast.error(t.settings.connectionError);
    } finally {
      setLoadingSettings(false);
    }
  };

  const updateUsername = async () => {
    setLoadingUsername(true);
    try {
      const response = await fetch("/api/user/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username }),
      });
      if (response.ok) {
        toast.success(t.settings.usernameUpdated);
      } else {
        const errorData = await response.json();
        console.error("Failed to update username:", errorData);
        toast.error(t.settings.updateUsernameError);
      }
    } catch (error) {
      console.error("Failed to update username:", error);
      toast.error(t.settings.connectionError);
    } finally {
      setLoadingUsername(false);
    }
  };


  const connectDiscord = async () => {
    setLoadingIntegrations(true);
    try {
      const response = await fetch(`/api/integrations/discord/connect${isDesktopApp ? "?desktop=1" : ""}`);
      if (response.ok) {
        const data = await response.json();
        // Redirect to Discord OAuth
        window.location.href = data.authUrl;
      } else {
        toast.error(t.settings.startConnectError);
      }
    } catch (error) {
      console.error("Failed to connect Discord:", error);
      toast.error(t.settings.connectionError);
    } finally {
      setLoadingIntegrations(false);
    }
  };

  const disconnectDiscord = async () => {
    if (!(await askConfirm({ title: t.settings.confirmDisconnectDiscord, action: t.nativeUi.disconnect, destructive: true }))) {
      return;
    }

    setLoadingIntegrations(true);
    try {
      const response = await fetch("/api/integrations/discord/disconnect", {
        method: "POST",
      });
      if (response.ok) {
        setIntegrations((prev) => prev.filter((i) => i.provider !== "discord"));
        toast.success(t.settings.discordDisconnected);
      } else {
        toast.error(t.settings.disconnectDiscordError);
      }
    } catch (error) {
      console.error("Failed to disconnect Discord:", error);
      toast.error(t.settings.connectionError);
    } finally {
      setLoadingIntegrations(false);
    }
  };

  const syncDiscord = async () => {
    setLoadingIntegrations(true);
    try {
      const response = await fetch("/api/integrations/discord/sync", {
        method: "POST",
      });
      if (response.ok) {
        const data = await response.json();
        // Refresh integrations
        await loadIntegrations();
        toast.success(t.settings.discordSynced);
      } else {
        toast.error(t.settings.syncError);
      }
    } catch (error) {
      console.error("Failed to sync Discord:", error);
      toast.error(t.settings.connectionError);
    } finally {
      setLoadingIntegrations(false);
    }
  };

  // A render helper, not a component: a component declared inside this one
  // is a new type on every render, so React remounted the buttons each time
  // (clicking one dropped keyboard focus).
  const renderAppearanceOption = (value: "light" | "dark" | "system", Icon: any, label: string) => {
    // Both classes used to be concatenated on every button regardless of
    // which theme was actually active (also with the arguments swapped --
    // getThemeUnselectedClass needs isDark, getThemeSelectedClass takes
    // none), so the picker never visually showed the current selection.
    const isSelected = mounted && value === appearance;
    return (
      <button
        key={value}
        type="button"
        aria-pressed={isSelected}
        onClick={() => setTheme(value)}
        className={`${isSelected ? getThemeSelectedClass() : getThemeUnselectedClass(false)} flex flex-col items-center rounded-xl border p-2`}
      >
        <Icon className="text-ocean-ink shrink-0 size-8" />
        <div className="text-center mt-1">
          <div className="text-sm font-bold">{label}</div>
          {value === "light" && <div className="mt-1 text-xs text-muted-foreground">{t.settings.lightDesc}</div>}
          {value === "dark" && <div className="mt-1 text-xs text-muted-foreground">{t.settings.darkDesc}</div>}
          {value === "system" && <div className="mt-1 text-xs text-muted-foreground">{t.settings.systemDesc}</div>}
        </div>
      </button>
    );
  };


  const discord = integrations.find((i) => i.provider === "discord");

  return (
    <div className="mx-auto w-full max-w-5xl">
      {/* The first section draws the line under the title. */}
      <PageHeader title={t.settings.title} lead={t.settings.subtitle} className="border-b-0" />

      <SettingsSection title={t.settings.appearance}>
        <div className="grid grid-cols-3 gap-2 sm:gap-3">
          {renderAppearanceOption("light", Sun, t.settings.light)}
          {renderAppearanceOption("dark", Moon, t.settings.dark)}
          {renderAppearanceOption("system", MonitorSmartphone, t.settings.system)}
        </div>
      </SettingsSection>

      <SettingsSection title={t.settings.language}>
        <div role="group" aria-label={t.settings.language} className="flex flex-wrap gap-2">
          {availableLanguages.map((lang) => (
            <button key={lang} type="button" lang={lang} aria-pressed={lang === language} onClick={() => setLanguage(lang)} className={pillClass(lang === language)}>
              {LANGUAGE_NAMES[lang]}
            </button>
          ))}
        </div>
      </SettingsSection>

      <SettingsSection title={t.settings.interface}>
        <SettingsRow label={t.settings.animations}>
          <Switch aria-label={t.settings.animations} checked={prefs.animations} onCheckedChange={(v) => setPref("animations", v)} />
        </SettingsRow>
        <SettingsRow label={t.settings.seasonal}>
          <Switch aria-label={t.settings.seasonal} checked={prefs.seasonal} onCheckedChange={(v) => setPref("seasonal", v)} />
        </SettingsRow>
        <SettingsRow label={t.settings.snowSettle}>
          <Switch
            aria-label={t.settings.snowSettle}
            checked={prefs.snowSettle}
            disabled={!prefs.seasonal}
            onCheckedChange={(v) => setPref("snowSettle", v)}
          />
        </SettingsRow>
      </SettingsSection>

      <SettingsSection title={t.settings.usernameTitle}>
        <div className="flex max-w-md gap-2">
          <Input
            aria-label={t.settings.usernameTitle}
            placeholder={t.settings.usernamePlaceholder}
            className="h-11 bg-[var(--card-bg)]"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            disabled={loadingUsername}
          />
          <Button onClick={updateUsername} disabled={loadingUsername || !username.trim()} variant="outline" className="h-11">
            {loadingUsername ? t.settings.saving : t.settings.save}
          </Button>
        </div>
      </SettingsSection>

      <SettingsSection id="integrations" title={t.settings.integrations}>
        <div className="flex flex-wrap items-center gap-4 border-b border-[var(--border-color)] pb-4 last:border-0 last:pb-0">
          {discordLogo}
          <div className="min-w-0 flex-1">
            <div className="font-bold">Discord</div>
            <div className="text-sm text-muted-foreground">{discord ? discord.username : t.settings.connectDiscordDesc}</div>
          </div>
          {discord ? (
            <>
              <Badge className="rounded-full border-0 bg-green-500/15 px-3 py-1 text-xs text-green-800 dark:text-green-300">{t.settings.connected}</Badge>
              <Button onClick={syncDiscord} disabled={loadingIntegrations} variant="outline">
                {loadingIntegrations ? t.settings.syncing : t.settings.syncData}
              </Button>
              <Button
                onClick={disconnectDiscord}
                aria-label={t.settings.disconnectDiscord}
                title={t.settings.disconnectDiscord}
                disabled={loadingIntegrations}
                variant="outline"
                size="icon"
                className="text-games-ink"
              >
                <Unlink aria-hidden="true" />
              </Button>
            </>
          ) : (
            <Button onClick={connectDiscord} disabled={loadingIntegrations} variant="outline">
              <Link2 aria-hidden="true" />
              {loadingIntegrations ? t.settings.connecting : t.settings.connectDiscord}
            </Button>
          )}
        </div>
        <DiscordAvatarSyncSwitch />
      </SettingsSection>

      <SettingsSection title={t.settings.categoryVisibility}>
        {(["games", "records", "dev"] as const).map((category) => (
          <SettingsRow key={category} label={t.islandPage[category].title}>
            <Switch
              aria-label={t.islandPage[category].title}
              checked={categoryVisibility[category]}
              onCheckedChange={(v) => setCategoryVisibilityPref(category, v)}
              disabled={loadingSettings}
            />
          </SettingsRow>
        ))}
      </SettingsSection>

      <NotificationMutesCard />
      <DeleteAccountCard />

      <p className="border-t border-[var(--border-color)] pt-5 text-sm text-muted-foreground">
        {t.settings.appVersion} {packageJson.version}
      </p>
    </div>
  );
}
