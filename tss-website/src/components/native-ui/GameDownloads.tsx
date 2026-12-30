"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import Link from "@/components/locale-link";
import { Progress } from "@/components/ui/progress";
import { useGameEvent, useHasGamesApi, useNotOnPage } from "@/hooks/use-desktop";
import { useLanguage } from "@/hooks/use-translation";
import { getGamesApi } from "@/lib/desktop-games";
import { withLocale } from "@/lib/i18n";
import type { GameSyncErrorEvent, GameSyncProgress } from "@/types/desktop-games";

/**
 * Games on their way, on the pages that do not show them themselves: a
 * download goes on while its player walks around the site.
 */
export function GameDownloads() {
  const { messages, language } = useLanguage();
  const words = messages.compGameInstall;
  const router = useRouter();
  const hasGames = useHasGamesApi();
  const [games, setGames] = useState<Record<string, GameSyncProgress>>({});
  const away = useNotOnPage(Object.keys(games));

  const forget = (gameId: string) => setGames(({ [gameId]: _done, ...rest }) => rest);

  useGameEvent<GameSyncProgress>("progress", (data) => setGames((prev) => ({ ...prev, [data.gameId]: data })), hasGames);
  useGameEvent<{ gameId: string }>("cancelled", ({ gameId }) => forget(gameId), hasGames);
  useGameEvent<{ gameId: string }>("complete", ({ gameId }) => {
    forget(gameId);
    if (!away.includes(gameId)) return;
    toast.success(words.ready, {
      description: games[gameId].name,
      action: { label: words.play, onClick: () => void getGamesApi()?.launch(gameId) },
    });
  }, hasGames);
  useGameEvent<GameSyncErrorEvent>("error", ({ gameId, error }) => {
    forget(gameId);
    if (!away.includes(gameId)) return;
    toast.error(games[gameId].name ?? words.failed, {
      description: error,
      action: { label: words.toLibrary, onClick: () => router.push(withLocale("/games/library", language)) },
    });
  }, hasGames);

  if (!away.length) return null;
  return (
    <div className="fixed bottom-20 left-4 z-40 flex w-64 flex-col gap-2 lg:bottom-4 lg:left-[256px]">
      {away.map((gameId) => {
        const { name, phase, bytesDone, bytesTotal } = games[gameId];
        const percent = bytesTotal ? Math.floor((bytesDone / bytesTotal) * 100) : 0;
        return (
          <Link
            key={gameId}
            href="/games/library"
            className="rounded-2xl border border-[var(--border-color)] bg-[var(--card-bg)] px-4 py-3 text-sm shadow-lg transition-colors hover:border-[var(--color-games)]"
          >
            <span className="flex items-baseline justify-between gap-3">
              <span className="truncate font-semibold">{name ?? words.downloading}</span>
              <span className="text-xs tabular-nums text-[var(--text-muted)]">{phase === "verifying" ? words.verifying : phase === "finalizing" ? words.finalizing : `${percent}%`}</span>
            </span>
            <Progress value={percent} aria-label={name ?? words.downloading} className="mt-2 h-1.5" />
          </Link>
        );
      })}
    </div>
  );
}
