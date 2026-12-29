import type { GamesAPI } from "@/types/desktop-games";

// The desktop app's game manager (tss-desktop/src-tauri/src/games.rs),
// which the app grants to this site's origin only
// (capabilities/games.json). null in a plain browser.

export type TauriGlobal = {
  core: { invoke: <T>(cmd: string, args?: Record<string, unknown>) => Promise<T> };
  event: { listen: <T>(event: string, handler: (e: { payload: T }) => void) => Promise<() => void> };
};

let tauriGames: GamesAPI | null = null;

function fromTauri(tauri: TauriGlobal): GamesAPI {
  const call = <T,>(cmd: string, args?: Record<string, unknown>) => tauri.core.invoke<T>(cmd, args);
  const on = <T,>(event: string) => (callback: (data: T) => void) => {
    void tauri.event.listen<T>(event, (e) => callback(e.payload));
  };
  return {
    getLibrary: () => call("game_get_library"),
    suggestInstallDir: (folderName) => call("game_suggest_install_dir", { folderName }),
    chooseInstallDir: (suggestedFolderName) => call("game_choose_install_dir", { suggestedFolderName }),
    syncStart: (payload) => call("game_sync_start", { payload }),
    cancelSync: (gameId) => call("game_cancel_sync", { gameId }),
    launch: (gameId) => call("game_launch", { gameId }),
    openFolder: (gameId) => call("game_open_folder", { gameId }),
    uninstall: (gameId) => call("game_uninstall", { gameId }),
    getStatus: (gameId) => call("game_get_status", { gameId }),
    onSyncProgress: on("game-sync-progress"),
    onSyncComplete: on("game-sync-complete"),
    onSyncError: on("game-sync-error"),
    onSyncCancelled: on("game-sync-cancelled"),
    onProcessStart: on("game-process-start"),
    onProcessExit: on("game-process-exit"),
    onLibraryUpdated: on("game-library-updated"),
    // useGameDownload subscribes once per app lifetime (its event bus), so
    // nothing ever removes these.
    removeAllGameListeners: () => {},
  };
}

/** The desktop app's command and event bridge; null in a plain browser. */
export function getTauri(): TauriGlobal | null {
  if (typeof window === "undefined") return null;
  const tauri = (window as unknown as { __TAURI__?: TauriGlobal }).__TAURI__;
  return document.documentElement.dataset.desktop === "tauri" && tauri?.core && tauri.event ? tauri : null;
}

export function getGamesApi(): GamesAPI | null {
  const tauri = getTauri();
  if (!tauri) return null;
  tauriGames ??= fromTauri(tauri);
  return tauriGames;
}
