import { getTauri } from "@/lib/desktop-games";

// The desktop app's audio plugin manager (tss-desktop/src-tauri/src/plugins.rs),
// granted to this site's origin only (capabilities/plugins.json).

export interface PluginBusy {
  slug: string;
  phase: "downloading" | "installing" | "uninstalling";
  percent: number;
}

export interface InstalledPlugins {
  /** false on systems our plugins don't run on. */
  supported: boolean;
  /** version is null for a plugin copied by hand from a zip. */
  installed: { slug: string; version: string | null }[];
  busy: PluginBusy | null;
}

export type PluginErrorCode = "busy" | "in-use" | "refused" | "offline" | "unavailable" | "not-installed" | "failed";

export type PluginResult = { success: true } | { success: false; error: PluginErrorCode; program?: string | null };

/** null in a browser and in app versions before 2.2.0, which have no plugin manager. */
export async function getInstalledPlugins(slugs: string[]): Promise<InstalledPlugins | null> {
  return (await getTauri()?.core.invoke<InstalledPlugins>("plugin_get_installed", { slugs }).catch(() => null)) ?? null;
}

export async function changePlugin(action: "install" | "uninstall", slug: string): Promise<PluginResult> {
  const failed: PluginResult = { success: false, error: "failed" };
  return (await getTauri()?.core.invoke<PluginResult>(`plugin_${action}`, { slug }).catch(() => failed)) ?? failed;
}

/** Calls back on every step of the running action, and with null once it is over. */
export function onPluginBusy(callback: (busy: PluginBusy | null) => void): () => void {
  const listening = getTauri()?.event.listen<PluginBusy | null>("plugin-busy", (e) => callback(e.payload));
  return () => void listening?.then((stop) => stop());
}
