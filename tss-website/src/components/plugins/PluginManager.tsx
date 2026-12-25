"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { CheckCircle2, Download, Loader2, RefreshCw, Trash2 } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { useIsDesktopApp } from "@/hooks/use-desktop";
import { useLanguage } from "@/hooks/use-translation";
import { isNewerVersion } from "@/lib/audio-plugins";
import { changePlugin, getInstalledPlugins, onPluginBusy, type InstalledPlugins, type PluginResult } from "@/lib/desktop-plugins";

// The audio plugins on this computer, in the desktop app on Windows
// (tss-desktop/src-tauri/src/plugins.rs). Everywhere else PluginControls
// shows its children: the plain download links.

interface ManagedPlugin {
  slug: string;
  name: string;
  /** The newest version on the site. */
  version: string;
  /** Has an installer the app can run. */
  installable: boolean;
}

interface Manager {
  plugins: ManagedPlugin[];
  /** undefined while the app answers, null when it has no plugin manager. */
  local: InstalledPlugins | null | undefined;
  /** The last finished action on this page. */
  outcome: { slug: string; result: PluginResult } | null;
  change: (action: "install" | "uninstall", slug: string) => void;
}

const ManagerContext = createContext<Manager | null>(null);

const fill = (text: string, values: Record<string, string | number>) =>
  text.replace(/\{(\w+)\}/g, (_, name: string) => String(values[name] ?? ""));

export function PluginManager({ plugins, children }: { plugins: ManagedPlugin[]; children: ReactNode }) {
  const inApp = useIsDesktopApp();
  const [local, setLocal] = useState<Manager["local"]>(undefined);
  const [outcome, setOutcome] = useState<Manager["outcome"]>(null);
  const slugs = plugins.map((p) => p.slug).join(" ");

  const refresh = useCallback(async () => setLocal(await getInstalledPlugins(slugs.split(" "))), [slugs]);

  useEffect(() => {
    if (!inApp) return;
    void refresh();
    // A plugin can also be removed in Windows settings meanwhile.
    window.addEventListener("focus", refresh);
    const stop = onPluginBusy((busy) => {
      setLocal((now) => now && { ...now, busy });
      if (!busy) void refresh();
    });
    return () => {
      window.removeEventListener("focus", refresh);
      stop();
    };
  }, [inApp, refresh]);

  const change = useCallback(
    async (action: "install" | "uninstall", slug: string) => {
      setOutcome(null);
      const result = await changePlugin(action, slug);
      await refresh();
      setOutcome({ slug, result });
    },
    [refresh]
  );

  const value = useMemo(
    () => ({ plugins, local: inApp ? local : null, outcome, change: (...args: Parameters<typeof change>) => void change(...args) }),
    [plugins, inApp, local, outcome, change]
  );
  return <ManagerContext.Provider value={value}>{children}</ManagerContext.Provider>;
}

/** "On this computer: 1 of 2. To update: 1." */
export function InstalledSummary() {
  const { t } = useLanguage();
  const manager = useContext(ManagerContext);
  if (!manager?.local?.supported) return null;
  const { plugins, local } = manager;
  const copy = t.recordsPlugins.manage;
  const updates = plugins.filter((p) => {
    const version = local.installed.find((i) => i.slug === p.slug)?.version;
    return version && isNewerVersion(p.version, version);
  }).length;
  return (
    <p role="status" className="-mb-4 font-semibold">
      {local.installed.length === 0
        ? copy.summaryNone
        : `${fill(copy.summary, { installed: local.installed.length, all: plugins.length })} ${
            updates > 0
              ? fill(copy.summaryUpdates, { count: updates })
              : local.installed.every((i) => i.version) // unknown for a hand-made copy
                ? copy.summaryUpToDate
                : ""
          }`}
    </p>
  );
}

export function PluginControls({ slug, children }: { slug: string; children: ReactNode }) {
  const { t } = useLanguage();
  const manager = useContext(ManagerContext);
  const plugin = manager?.plugins.find((p) => p.slug === slug);
  if (!manager || !plugin || manager.local === null || manager.local?.supported === false) return children;
  const copy = t.recordsPlugins.manage;
  const { local, outcome, change } = manager;
  if (!local) return <p className="text-sm text-[var(--text-muted)]">{copy.checking}</p>;

  const here = local.installed.find((i) => i.slug === slug);
  const canUpdate = !!here?.version && isNewerVersion(plugin.version, here.version);
  const busy = local.busy?.slug === slug ? local.busy : null;
  const result = !busy && outcome?.slug === slug ? outcome.result : null;

  if (busy) {
    return (
      <div role="status" className="flex flex-col gap-2">
        <p className="flex items-center gap-2 font-semibold">
          <Loader2 className="h-5 w-5 shrink-0 animate-spin" aria-hidden="true" />
          {busy.phase === "downloading" ? `${copy.downloading} ${busy.percent}%` : copy[busy.phase]}
        </p>
        {busy.phase === "downloading" && <Progress value={busy.percent} indicatorClassName="bg-[var(--accent)]" aria-label={copy.downloading} />}
      </div>
    );
  }

  // Nothing to install yet, and nothing the app could remove.
  if (!plugin.installable && !here?.version) {
    return (
      <>
        <p className="text-sm text-[var(--text-muted)]">{copy.noInstaller}</p>
        {children}
      </>
    );
  }

  const offersInstall = plugin.installable && (!here?.version || canUpdate);
  const buttonClass = "h-11 flex-1 rounded-xl border-2 border-[var(--text)] text-base font-semibold dark:border-[var(--text)]";
  return (
    <div className="flex flex-col gap-3">
      <p className="flex items-center gap-2 text-sm font-semibold">
        {here?.version && <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden="true" />}
        {here?.version ? fill(copy.installed, { version: here.version }) : here ? copy.manual : copy.notInstalled}
      </p>
      <div className="flex flex-wrap gap-3">
        {offersInstall && (
          <Button className={`${buttonClass} bg-[var(--accent)] text-black hover:bg-[var(--accent)]/80`} disabled={!!local.busy} onClick={() => change("install", slug)}>
            {canUpdate ? <RefreshCw aria-hidden="true" /> : <Download aria-hidden="true" />}
            {canUpdate ? fill(copy.updateTo, { version: plugin.version }) : copy.install}
          </Button>
        )}
        {here?.version && (
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="outline" className={buttonClass} disabled={!!local.busy}>
                <Trash2 aria-hidden="true" />
                {copy.uninstall}
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>{fill(copy.uninstallTitle, { name: plugin.name })}</AlertDialogTitle>
                <AlertDialogDescription>{copy.uninstallDesc}</AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>{copy.cancel}</AlertDialogCancel>
                <AlertDialogAction onClick={() => change("uninstall", slug)}>{copy.uninstall}</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        )}
      </div>
      {result &&
        (result.success ? (
          <p role="status" className="text-sm">{copy.rescan}</p>
        ) : (
          <p role="alert" className="text-sm text-red-700 dark:text-red-400">
            {fill(copy.errors[result.error] ?? copy.errors.failed, { program: result.program || "DAW" })}
          </p>
        ))}
      {offersInstall && <p className="text-sm text-[var(--text-muted)]">{copy.license}</p>}
    </div>
  );
}
