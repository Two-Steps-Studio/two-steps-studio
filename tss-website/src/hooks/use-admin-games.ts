"use client";

import { useCallback, useEffect, useState } from "react";
import type { AdminGame } from "@/lib/game-availability";

/** Every game for the panels under /admin/games. */
export function useAdminGames() {
  const [games, setGames] = useState<AdminGame[]>([]);
  const [state, setState] = useState<"loading" | "forbidden" | "error" | "ready">("loading");

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/games", { cache: "no-store" });
      if (res.status === 401 || res.status === 403) return setState("forbidden");
      if (!res.ok) throw new Error(String(res.status));
      setGames((await res.json()).data);
      setState("ready");
    } catch {
      setState("error");
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  return { games, state, load };
}
