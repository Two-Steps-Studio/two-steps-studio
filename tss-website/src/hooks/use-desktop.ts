import { useEffect, useState, useCallback, useReducer, useRef, useSyncExternalStore } from 'react';
import { getGamesApi } from '@/lib/desktop-games';
import type {
  LibraryEntry, GameSyncProgress, GameSyncCompleteEvent, GameSyncErrorEvent,
  GameProcessExitEvent, GameLibraryUpdatedEvent, GameSyncMode, GameSyncFileEntry,
} from '@/types/desktop-games';

// The site inside the desktop app (tss-desktop, Tauri). The app marks
// <html data-desktop="tauri"> before the page's scripts run.

const noopSubscribe = () => () => {};

/**
 * Inside the desktop app. Use it for what depends on the app itself, such
 * as sending Discord/Google sign-in back through tss://auth/callback.
 */
export function useIsDesktopApp(): boolean {
  return useSyncExternalStore(
    noopSubscribe,
    () => document.documentElement.dataset.desktop === "tauri",
    () => false
  );
}

/** The desktop app's game manager is available. */
export function useHasGamesApi(): boolean {
  return useSyncExternalStore(noopSubscribe, () => getGamesApi() !== null, () => false);
}

// The app's events are subscribed to once per page and fanned out to each
// useGameDownload instance (one per game card in a library list).
type GameEventName = 'progress' | 'complete' | 'error' | 'cancelled' | 'processExit' | 'libraryUpdated';
const gameEventListeners: Record<GameEventName, Set<(data: any) => void>> = {
  progress: new Set(),
  complete: new Set(),
  error: new Set(),
  cancelled: new Set(),
  processExit: new Set(),
  libraryUpdated: new Set(),
};
let gameEventBusInitialized = false;

function ensureGameEventBus() {
  if (gameEventBusInitialized || typeof window === 'undefined' || !getGamesApi()) return;
  gameEventBusInitialized = true;
  const g = getGamesApi()!;
  g.onSyncProgress((data) => gameEventListeners.progress.forEach((cb) => cb(data)));
  g.onSyncComplete((data) => gameEventListeners.complete.forEach((cb) => cb(data)));
  g.onSyncError((data) => gameEventListeners.error.forEach((cb) => cb(data)));
  g.onSyncCancelled((data) => gameEventListeners.cancelled.forEach((cb) => cb(data)));
  g.onProcessExit((data) => gameEventListeners.processExit.forEach((cb) => cb(data)));
  g.onLibraryUpdated((data) => gameEventListeners.libraryUpdated.forEach((cb) => cb(data)));
}

function useGameEvent<T>(name: GameEventName, handler: (data: T) => void, enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;
    ensureGameEventBus();
    gameEventListeners[name].add(handler as (data: any) => void);
    return () => {
      gameEventListeners[name].delete(handler as (data: any) => void);
    };
  }, [name, handler, enabled]);
}

/**
 * Hook for the local installed-games library (the desktop app's
 * game-library.json, tss-desktop/src-tauri/src/games.rs).
 */
export function useGameLibrary() {
  const hasGames = useHasGamesApi();
  const [library, setLibrary] = useState<Record<string, LibraryEntry>>({});
  const [loaded, setLoaded] = useState(false);
  // Outside the desktop app there is no library to wait for.
  const isLoading = hasGames && !loaded;

  // State is only set in the promise callback, never synchronously - the
  // effect below calls this on mount.
  const refresh = useCallback(async (): Promise<void> => {
    if (!hasGames) return;
    return getGamesApi()!.getLibrary().then((result) => {
      if (result.success && result.library) {
        setLibrary(result.library);
      }
      setLoaded(true);
    });
  }, [hasGames]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const onLibraryUpdated = useCallback((data: GameLibraryUpdatedEvent) => {
    setLibrary((prev) => {
      const next = { ...prev };
      if (data.entry) {
        next[data.gameId] = data.entry;
      } else {
        delete next[data.gameId];
      }
      return next;
    });
  }, []);
  useGameEvent('libraryUpdated', onLibraryUpdated, hasGames);

  return { library, isLoading, refresh };
}

export type GameDownloadStatus =
  | 'not-installed' | 'checking' | 'downloading' | 'verifying'
  | 'installed' | 'update-available' | 'updating' | 'repairing'
  | 'running' | 'error';

/**
 * Orchestrates one game's full install/update/repair/launch/uninstall
 * lifecycle: fetches the manifest + signed URLs from the Next.js API
 * (same-origin, cookie session already attached), hands a flat file list
 * to the desktop app in one call, and tracks progress —
 * same state-machine shape as useAutoUpdater() above.
 */
export function useGameDownload(gameId: number, platform: string = 'windows') {
  const hasGames = useHasGamesApi();
  const { library, refresh: refreshLibrary } = useGameLibrary();
  const gameIdStr = String(gameId);
  const libraryEntry = library[gameIdStr] || null;

  const [currentReleaseId, setCurrentReleaseId] = useState<string | null>(null);
  const [currentVersion, setCurrentVersion] = useState<string | null>(null);
  const [activePhase, setActivePhase] = useState<GameDownloadStatus | null>(null);
  const [progress, setProgress] = useState<GameSyncProgress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pid, setPid] = useState<number | null>(null);
  const modeRef = useRef<GameSyncMode>('install');

  // Bumped to refetch the current release (after a sync completes). The fetch
  // lives in the effect, so a response that arrives after a newer request
  // started is dropped.
  const [releaseKey, refetchCurrentRelease] = useReducer((n: number) => n + 1, 0);

  useEffect(() => {
    let ignore = false;
    (async () => {
      try {
        const res = await fetch(`/api/games/${gameId}/releases/current?platform=${encodeURIComponent(platform)}`);
        const data = await res.json();
        if (ignore) return;
        if (data.success && data.data) {
          setCurrentReleaseId(data.data.id);
          setCurrentVersion(data.data.version);
        } else {
          setCurrentReleaseId(null);
          setCurrentVersion(null);
        }
      } catch (err) {
        console.error('Failed to fetch current release:', err);
      }
    })();
    return () => {
      ignore = true;
    };
  }, [gameId, platform, releaseKey]);

  // The main process already tracks running/syncing state independently of
  // any particular component instance (games.rs's running/syncing
  // state, exposed over game_get_status),
  // but this hook only ever set pid/activePhase from launch()'s own return
  // value and live progress/exit events - both reset to null on mount. A
  // game already running (or mid-sync) before this page was opened, or
  // still running after navigating away and back, showed as
  // "not-installed"/"installed" here until an event happened to fire.
  useEffect(() => {
    if (!hasGames) return;
    let cancelled = false;
    getGamesApi()!.getStatus(gameIdStr).then((result) => {
      if (cancelled) return;
      if (result.status === 'running') {
        setPid(result.pid ?? null);
      } else if (result.status === 'syncing') {
        setActivePhase('checking');
      }
    });
    return () => {
      cancelled = true;
    };
  }, [hasGames, gameIdStr]);

  const matchesThisGame = useCallback((data: { gameId: string }) => data.gameId === gameIdStr, [gameIdStr]);

  useGameEvent<GameSyncProgress>('progress', (data) => {
    if (!matchesThisGame(data)) return;
    setProgress(data);
    setActivePhase(data.phase === 'verifying' ? 'verifying' : modeRef.current === 'update' ? 'updating' : modeRef.current === 'repair' ? 'repairing' : 'downloading');
  }, hasGames);

  useGameEvent<GameSyncCompleteEvent>('complete', (data) => {
    if (!matchesThisGame(data)) return;
    setActivePhase(null);
    setProgress(null);
    refreshLibrary();
    refetchCurrentRelease();
  }, hasGames);

  useGameEvent<GameSyncErrorEvent>('error', (data) => {
    if (!matchesThisGame(data)) return;
    setError(data.error);
    setActivePhase('error');
    setProgress(null);
  }, hasGames);

  useGameEvent<{ gameId: string }>('cancelled', (data) => {
    if (!matchesThisGame(data)) return;
    setActivePhase(null);
    setProgress(null);
  }, hasGames);

  useGameEvent<GameProcessExitEvent>('processExit', (data) => {
    if (!matchesThisGame(data)) return;
    setPid(null);
  }, hasGames);

  const runSync = useCallback(async (mode: GameSyncMode, installDirOverride?: string) => {
    if (!hasGames || !currentReleaseId) return;
    setError(null);

    const installDir = installDirOverride || libraryEntry?.installDir;
    if (!installDir) {
      setError('Nie wybrano lokalizacji instalacji');
      return;
    }

    try {
      const manifestRes = await fetch(`/api/games/${gameId}/releases/${currentReleaseId}/manifest`);
      const manifestData = await manifestRes.json();
      if (!manifestData.success) throw new Error(manifestData.error || 'Nie udało się pobrać manifestu');

      const files = manifestData.data.manifest.files as { path: string; size: number; sha256: string }[];
      const executablePath = manifestData.data.executable_path as string;
      const version = manifestData.data.version as string;

      // Repair only needs URLs for files that don't already match locally,
      // but re-signing everything is cheap (no bytes moved) and simpler —
      // the main process still skips files that already verify by hash.
      const paths = files.map((f) => f.path);
      const urlsRes = await fetch(`/api/games/${gameId}/releases/${currentReleaseId}/signed-urls`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ paths }),
      });
      const urlsData = await urlsRes.json();
      if (!urlsData.success) throw new Error(urlsData.error || 'Nie udało się uzyskać adresów pobierania');

      const urlByPath = new Map<string, string>(urlsData.data.urls.map((u: { path: string; signedUrl: string }) => [u.path, u.signedUrl]));
      const syncFiles: GameSyncFileEntry[] = files
        .filter((f) => urlByPath.has(f.path))
        .map((f) => ({ ...f, signedUrl: urlByPath.get(f.path)! }));

      modeRef.current = mode;
      setActivePhase(mode === 'update' ? 'updating' : mode === 'repair' ? 'repairing' : 'downloading');

      const result = await getGamesApi()!.syncStart({
        gameId: gameIdStr,
        releaseId: currentReleaseId,
        version,
        platform,
        mode,
        installDir,
        executablePath,
        files: syncFiles,
      });
      if (!result.success) throw new Error(result.error || 'Nie udało się rozpocząć synchronizacji');
    } catch (err: any) {
      setError(err.message || 'Nieznany błąd');
      setActivePhase('error');
    }
  }, [hasGames, currentReleaseId, libraryEntry, gameId, gameIdStr, platform]);

  const install = useCallback(async (suggestedFolderName: string) => {
    if (!hasGames) return;
    const dirResult = await getGamesApi()!.chooseInstallDir(suggestedFolderName);
    if (dirResult.canceled || !dirResult.path) return;
    await runSync('install', dirResult.path);
  }, [hasGames, runSync]);

  const update = useCallback(() => runSync('update'), [runSync]);
  const repair = useCallback(() => runSync('repair'), [runSync]);

  const cancel = useCallback(async () => {
    if (!hasGames) return;
    await getGamesApi()!.cancelSync(gameIdStr);
  }, [hasGames, gameIdStr]);

  const launch = useCallback(async () => {
    if (!hasGames) return;
    setError(null);
    const result = await getGamesApi()!.launch(gameIdStr);
    if (!result.success) {
      setError(result.error || 'Nie udało się uruchomić gry');
      return;
    }
    setPid(result.pid || null);
  }, [hasGames, gameIdStr]);

  const uninstall = useCallback(async () => {
    if (!hasGames) return;
    const result = await getGamesApi()!.uninstall(gameIdStr);
    if (!result.success) {
      setError(result.error || 'Nie udało się odinstalować gry');
      return;
    }
    refreshLibrary();
  }, [hasGames, gameIdStr, refreshLibrary]);

  let status: GameDownloadStatus;
  if (activePhase) {
    status = activePhase;
  } else if (pid) {
    status = 'running';
  } else if (!libraryEntry) {
    status = 'not-installed';
  } else if (currentVersion && libraryEntry.version !== currentVersion) {
    status = 'update-available';
  } else {
    status = 'installed';
  }

  return {
    status, progress, error, libraryEntry, currentVersion,
    install, update, repair, cancel, launch, uninstall,
  };
}
