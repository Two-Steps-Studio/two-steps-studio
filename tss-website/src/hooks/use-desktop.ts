import { useAuth } from '@/hooks/use-auth';
import { useEffect, useState, useCallback, useRef, useSyncExternalStore } from 'react';
import { useLanguage } from '@/hooks/use-translation';
import { getGamesApi } from '@/lib/desktop-games';
import { addSample, speedOf, type SpeedSample } from '@/lib/download-speed';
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
export type GameEventName = 'progress' | 'complete' | 'error' | 'cancelled' | 'processStart' | 'processExit' | 'libraryUpdated';
const gameEventListeners: Record<GameEventName, Set<(data: any) => void>> = {
  progress: new Set(),
  complete: new Set(),
  error: new Set(),
  cancelled: new Set(),
  processStart: new Set(),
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
  g.onProcessStart((data) => gameEventListeners.processStart.forEach((cb) => cb(data)));
  g.onProcessExit((data) => gameEventListeners.processExit.forEach((cb) => cb(data)));
  g.onLibraryUpdated((data) => gameEventListeners.libraryUpdated.forEach((cb) => cb(data)));
}

export function useGameEvent<T>(name: GameEventName, handler: (data: T) => void, enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;
    ensureGameEventBus();
    gameEventListeners[name].add(handler as (data: any) => void);
    return () => {
      gameEventListeners[name].delete(handler as (data: any) => void);
    };
  }, [name, handler, enabled]);
}

// The games whose own progress is on the page right now, so the app's
// download card (native-ui/GameDownloads.tsx) does not show it twice.
const gamesOnPage = new Map<string, number>();
const gamesOnPageListeners = new Set<() => void>();

function showOnPage(gameId: string) {
  const add = (n: number) => {
    gamesOnPage.set(gameId, (gamesOnPage.get(gameId) ?? 0) + n);
    gamesOnPageListeners.forEach((changed) => changed());
  };
  add(1);
  return () => add(-1);
}

const isOnPage = (gameId: string) => (gamesOnPage.get(gameId) ?? 0) > 0;

/** Of `gameIds`, those with no progress of their own on this page. */
export function useNotOnPage(gameIds: string[]): string[] {
  const away = useSyncExternalStore(
    (changed) => {
      gamesOnPageListeners.add(changed);
      return () => gamesOnPageListeners.delete(changed);
    },
    () => gameIds.filter((id) => !isOnPage(id)).join(),
    () => ""
  );
  return away ? away.split(",") : [];
}

/**
 * Hook for the local installed-games library (the desktop app's
 * game-library.json, tss-desktop/src-tauri/src/games.rs).
 */
export function useGameLibrary() {
  const hasGames = useHasGamesApi();
  const [library, setLibrary] = useState<Record<string, LibraryEntry>>({});
  const [unfinished, setUnfinished] = useState<Record<string, LibraryEntry>>({});
  const [isLoading, setIsLoading] = useState(true);

  const refresh = useCallback(async () => {
    if (!hasGames) {
      setIsLoading(false);
      return;
    }
    const result = await getGamesApi()!.getLibrary();
    if (result.success && result.library) {
      setLibrary(result.library);
      setUnfinished(result.unfinished ?? {});
    }
    setIsLoading(false);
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

  return { library, unfinished, isLoading, refresh };
}

export type GameDownloadStatus =
  | 'not-installed' | 'unfinished' | 'checking' | 'downloading' | 'verifying' | 'finalizing' | 'starting'
  | 'installed' | 'update-available' | 'updating' | 'repairing'
  | 'running' | 'unavailable' | 'needs-login' | 'error';

/** The release platform this computer can run (game_releases.platform). */
function currentPlatform(): string {
  if (typeof navigator === 'undefined') return 'windows';
  if (/Linux/.test(navigator.userAgent)) return 'linux';
  return /Mac/.test(navigator.userAgent) ? 'macos' : 'windows';
}

/**
 * Orchestrates one game's full install/update/repair/launch/uninstall
 * lifecycle: fetches the manifest + signed URLs from the Next.js API
 * (same-origin, cookie session already attached), hands a flat file list
 * to the desktop app in one call, and tracks progress.
 */
export function useGameDownload(gameId: number) {
  const platform = currentPlatform();
  const hasGames = useHasGamesApi();
  const { library, unfinished, refresh: refreshLibrary } = useGameLibrary();
  const words = useLanguage().messages.compGameInstall;
  const gameIdStr = String(gameId);
  const libraryEntry = library[gameIdStr] || null;
  // An install that was cancelled or cut off, also before a restart of the app.
  const unfinishedDir = libraryEntry ? undefined : unfinished[gameIdStr]?.installDir;

  const [currentReleaseId, setCurrentReleaseId] = useState<string | null>(null);
  const [currentVersion, setCurrentVersion] = useState<string | null>(null);
  const [activePhase, setActivePhase] = useState<GameDownloadStatus | null>(null);
  const [progress, setProgress] = useState<GameSyncProgress | null>(null);
  const [samples, setSamples] = useState<SpeedSample[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [pid, setPid] = useState<number | null>(null);
  // The release request has been answered: without one, there is nothing to
  // install on this system.
  const [releaseChecked, setReleaseChecked] = useState(false);
  // Releases are for signed-in players only.
  const [needsLogin, setNeedsLogin] = useState(false);
  const modeRef = useRef<GameSyncMode>('install');
  // Where the last sync went, so a retry continues there (games.rs skips
  // the files that are already complete).
  const installDirRef = useRef<string | null>(null);

  const { user, loading: authLoading } = useAuth();
  const isGuest = !authLoading && !user;

  const fetchCurrentRelease = useCallback(async (): Promise<string | null> => {
    // The answer to a guest is known: do not ask for a 401.
    if (isGuest) {
      setNeedsLogin(true);
      return null;
    }
    try {
      const res = await fetch(`/api/games/${gameId}/releases/current?platform=${encodeURIComponent(platform)}`);
      setNeedsLogin(res.status === 401);
      const data = await res.json();
      if (data.success && data.data) {
        setCurrentReleaseId(data.data.id);
        setCurrentVersion(data.data.version);
      } else {
        setCurrentReleaseId(null);
        setCurrentVersion(null);
      }
      // A failed request says nothing about whether a release exists.
      setReleaseChecked(res.ok || res.status === 404);
      return data.success && data.data ? data.data.id : null;
    } catch (err) {
      console.error('Failed to fetch current release:', err);
      return null;
    }
  }, [gameId, platform, isGuest]);

  useEffect(() => {
    if (!authLoading) fetchCurrentRelease();
  }, [fetchCurrentRelease, authLoading]);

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

  useEffect(() => (hasGames ? showOnPage(gameIdStr) : undefined), [hasGames, gameIdStr]);

  const matchesThisGame = useCallback((data: { gameId: string }) => data.gameId === gameIdStr, [gameIdStr]);

  useGameEvent<GameSyncProgress>('progress', (data) => {
    if (!matchesThisGame(data)) return;
    setProgress(data);
    // Checking files counts bytes too, but not downloaded ones.
    setSamples((prev) => (data.phase === 'downloading' ? addSample(prev, { at: Date.now(), bytes: data.bytesDone }) : []));
    setActivePhase(data.phase !== 'downloading' ? data.phase : modeRef.current === 'update' ? 'updating' : modeRef.current === 'repair' ? 'repairing' : 'downloading');
  }, hasGames);

  useGameEvent<GameSyncCompleteEvent>('complete', (data) => {
    if (!matchesThisGame(data)) return;
    setActivePhase(null);
    setProgress(null);
    setError(null);
    refreshLibrary();
    fetchCurrentRelease();
  }, hasGames);

  useGameEvent<GameSyncErrorEvent>('error', (data) => {
    if (!matchesThisGame(data)) return;
    setError(data.error);
    setActivePhase('error');
    setProgress(null);
    refreshLibrary();
  }, hasGames);

  useGameEvent<{ gameId: string }>('cancelled', (data) => {
    if (!matchesThisGame(data)) return;
    setActivePhase(null);
    setProgress(null);
    refreshLibrary();
  }, hasGames);

  useGameEvent<{ gameId: string; pid: number }>('processStart', (data) => {
    if (!matchesThisGame(data)) return;
    setPid(data.pid);
  }, hasGames);

  useGameEvent<GameProcessExitEvent>('processExit', (data) => {
    if (!matchesThisGame(data)) return;
    setPid(null);
  }, hasGames);

  const runSync = useCallback(async (mode: GameSyncMode, installDirOverride?: string) => {
    if (!hasGames) return;
    setError(null);

    const installDir = installDirOverride || libraryEntry?.installDir || unfinishedDir;
    if (!installDir) {
      setError(words.noFolder);
      return;
    }
    modeRef.current = mode;
    installDirRef.current = installDir;
    // Busy from the click on, not only once the files start moving.
    setActivePhase('checking');

    try {
      // Unknown when the page opened without internet, or signed out.
      const releaseId = currentReleaseId ?? (await fetchCurrentRelease());
      if (!releaseId) throw new Error(words.noVersion);

      const manifestRes = await fetch(`/api/games/${gameId}/releases/${releaseId}/manifest`);
      const manifestData = await manifestRes.json();
      if (!manifestData.success) throw new Error(manifestData.error || words.noFiles);

      const files = manifestData.data.manifest.files as { path: string; size: number; sha256: string }[];
      const executablePath = manifestData.data.executable_path as string;
      const version = manifestData.data.version as string;

      // Repair only needs URLs for files that don't already match locally,
      // but re-signing everything is cheap (no bytes moved) and simpler —
      // the main process still skips files that already verify by hash.
      const paths = files.map((f) => f.path);
      const urlsRes = await fetch(`/api/games/${gameId}/releases/${releaseId}/signed-urls`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ paths }),
      });
      const urlsData = await urlsRes.json();
      if (!urlsData.success) throw new Error(urlsData.error || words.noFiles);

      const urlByPath = new Map<string, string>(urlsData.data.urls.map((u: { path: string; signedUrl: string }) => [u.path, u.signedUrl]));
      // Leaving a file out would "finish" a game that cannot start.
      const missing = files.find((f) => !urlByPath.has(f.path));
      if (missing) throw new Error(`${words.noFiles} (${missing.path})`);
      const syncFiles: GameSyncFileEntry[] = files.map((f) => ({ ...f, signedUrl: urlByPath.get(f.path)! }));

      setActivePhase(mode === 'update' ? 'updating' : mode === 'repair' ? 'repairing' : 'downloading');

      const result = await getGamesApi()!.syncStart({
        gameId: gameIdStr,
        releaseId,
        version,
        platform,
        mode,
        installDir,
        executablePath,
        files: syncFiles,
      });
      if (!result.success) throw new Error(result.error || words.failed);
    } catch (err: any) {
      setError(err.message || words.failed);
      setActivePhase('error');
    }
  }, [hasGames, currentReleaseId, fetchCurrentRelease, libraryEntry, unfinishedDir, gameId, gameIdStr, platform, words]);

  const install = useCallback((installDir: string) => runSync('install', installDir), [runSync]);
  const resume = useCallback(() => runSync('install'), [runSync]);
  const update = useCallback(() => runSync('update'), [runSync]);
  const repair = useCallback(() => runSync('repair'), [runSync]);
  const retry = useCallback(() => runSync(modeRef.current, installDirRef.current ?? undefined), [runSync]);

  const cancel = useCallback(async () => {
    if (!hasGames) return;
    await getGamesApi()!.cancelSync(gameIdStr);
  }, [hasGames, gameIdStr]);

  const launch = useCallback(async () => {
    if (!hasGames) return;
    setError(null);
    // Windows can take seconds to check a new game before it starts it.
    setActivePhase('starting');
    const result = await getGamesApi()!.launch(gameIdStr);
    setActivePhase(null);
    if (!result.success) {
      setError(result.error || words.failed);
      return;
    }
    setPid(result.pid || null);
  }, [hasGames, gameIdStr, words]);

  const uninstall = useCallback(async () => {
    if (!hasGames) return;
    setError(null);
    const result = await getGamesApi()!.uninstall(gameIdStr);
    if (!result.success) {
      setError(result.error || words.failed);
      return;
    }
    refreshLibrary();
  }, [hasGames, gameIdStr, refreshLibrary, words]);

  const openFolder = useCallback(async () => {
    const result = await getGamesApi()?.openFolder(gameIdStr).catch(() => null);
    return result?.success ?? false;
  }, [gameIdStr]);

  let status: GameDownloadStatus;
  if (activePhase) {
    status = activePhase;
  } else if (pid) {
    status = 'running';
  } else if (!libraryEntry) {
    status = needsLogin ? 'needs-login' : releaseChecked && !currentReleaseId ? 'unavailable' : unfinishedDir ? 'unfinished' : 'not-installed';
  } else if (currentVersion && libraryEntry.version !== currentVersion) {
    status = 'update-available';
  } else {
    status = 'installed';
  }

  return {
    status, progress, speed: speedOf(samples), error, libraryEntry, currentVersion,
    install, resume, update, repair, retry, cancel, launch, uninstall, openFolder,
  };
}
