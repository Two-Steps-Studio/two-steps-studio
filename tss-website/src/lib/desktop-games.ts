import type { GameElectronAPI } from "@/types/electron";

// The game manager of whichever desktop app the page runs in, behind the
// Electron API shape useGameDownload already speaks:
// - Electron: window.electron.games (electron/preload.js);
// - Tauri (tss-desktop): commands from src-tauri/src/games.rs, which the
//   app grants to this site's origin only (capabilities/games.json).
// null in a plain browser.

type TauriGlobal = {
  core: { invoke: <T>(cmd: string, args?: Record<string, unknown>) => Promise<T> };
  event: { listen: <T>(event: string, handler: (e: { payload: T }) => void) => Promise<() => void> };
};

let tauriGames: GameElectronAPI | null = null;

function fromTauri(tauri: TauriGlobal): GameElectronAPI {
  const call = <T,>(cmd: string, args?: Record<string, unknown>) => tauri.core.invoke<T>(cmd, args);
  const on = <T,>(event: string) => (callback: (data: T) => void) => {
    void tauri.event.listen<T>(event, (e) => callback(e.payload));
  };
  return {
    getLibrary: () => call("game_get_library"),
    chooseInstallDir: (suggestedFolderName) => call("game_choose_install_dir", { suggestedFolderName }),
    syncStart: (payload) => call("game_sync_start", { payload }),
    cancelSync: (gameId) => call("game_cancel_sync", { gameId }),
    launch: (gameId) => call("game_launch", { gameId }),
    uninstall: (gameId) => call("game_uninstall", { gameId }),
    getStatus: (gameId) => call("game_get_status", { gameId }),
    onSyncProgress: on("game-sync-progress"),
    onSyncComplete: on("game-sync-complete"),
    onSyncError: on("game-sync-error"),
    onSyncCancelled: on("game-sync-cancelled"),
    onProcessExit: on("game-process-exit"),
    onLibraryUpdated: on("game-library-updated"),
    // useGameDownload subscribes once per app lifetime (its event bus), so
    // nothing ever removes these.
    removeAllGameListeners: () => {},
  };
}

export function getGamesApi(): GameElectronAPI | null {
  if (typeof window === "undefined") return null;
  if (window.electron?.games) return window.electron.games;
  const tauri = (window as unknown as { __TAURI__?: TauriGlobal }).__TAURI__;
  if (document.documentElement.dataset.desktop !== "tauri" || !tauri?.core || !tauri.event) return null;
  tauriGames ??= fromTauri(tauri);
  return tauriGames;
}
