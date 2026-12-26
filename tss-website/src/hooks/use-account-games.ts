import { useCallback, useEffect, useSyncExternalStore } from "react";
import { useAuth } from "@/hooks/use-auth";

// The games on the signed-in player's account (/api/user/games). One list
// for the whole page: every game card reads it and one request fills it.

type AccountGames = {
  userId: string | null;
  /** unavailable: offline, or the database has no library yet. */
  status: "loading" | "ready" | "unavailable";
  gameIds: number[];
};

const EMPTY: AccountGames = { userId: null, status: "loading", gameIds: [] };
let current = EMPTY;
const listeners = new Set<() => void>();

function set(next: AccountGames) {
  current = next;
  listeners.forEach((l) => l());
}
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

async function load(userId: string) {
  if (current.userId === userId && current.status !== "unavailable") return;
  set({ userId, status: "loading", gameIds: [] });
  let next: AccountGames = { userId, status: "unavailable", gameIds: [] };
  try {
    const res = await fetch("/api/user/games");
    const body = await res.json();
    if (res.ok && body.available) next = { userId, status: "ready", gameIds: body.gameIds };
  } catch {
    // Offline: installed games still have to start.
  }
  // Someone else may have signed in meanwhile.
  if (current.userId === userId) set(next);
}

/** Resolves to false when the server refused or could not be reached. */
async function change(gameId: number, onAccount: boolean): Promise<boolean> {
  const { userId } = current;
  try {
    const res = onAccount
      ? await fetch("/api/user/games", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ gameId }) })
      : await fetch(`/api/user/games?gameId=${gameId}`, { method: "DELETE" });
    if (!res.ok) return false;
  } catch {
    return false;
  }
  if (current.userId === userId) {
    const others = current.gameIds.filter((id) => id !== gameId);
    set({ ...current, gameIds: onAccount ? [gameId, ...others] : others });
  }
  return true;
}

export function useAccountGames() {
  const { user, loading } = useAuth();
  const userId = user?.id ?? null;
  const state = useSyncExternalStore(subscribe, () => current, () => EMPTY);

  useEffect(() => {
    if (userId) void load(userId);
  }, [userId]);

  const add = useCallback((gameId: number) => change(gameId, true), []);
  const remove = useCallback((gameId: number) => change(gameId, false), []);

  const mine = state.userId === userId ? state : EMPTY;
  const status = loading ? "loading" : !userId ? "signed-out" : mine.status;
  return { status, gameIds: mine.gameIds, add, remove } as const;
}
