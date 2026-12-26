"use client";

import { useState } from "react";
import { Library } from "lucide-react";
import Link from "@/components/locale-link";
import { GameInstallControls } from "@/components/Games/GameInstallControls";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useHasGamesApi } from "@/hooks/use-desktop";
import { useLanguage } from "@/hooks/use-translation";
import type { LibraryEntry } from "@/types/desktop-games";
import type { Game } from "@/types/games-records";

interface LibraryCardProps {
  gameId: number;
  game?: Game;
  /** Set when the game is on this computer. */
  installed?: LibraryEntry;
  /** Takes the game off the account; missing when it isn't on it. */
  onRemove?: () => Promise<boolean>;
}

export function LibraryCard({ gameId, game, installed, onRemove }: LibraryCardProps) {
  const { t } = useLanguage();
  const hasGames = useHasGamesApi();
  const [removeFailed, setRemoveFailed] = useState(false);

  return (
    <Card className="group relative overflow-hidden rounded-2xl border border-[var(--border-color)] bg-[var(--card-bg)] hover:border-[var(--color-games)] transition-all duration-300 hover:-translate-y-1">
      <div className="aspect-[2/3] w-full overflow-hidden bg-[var(--surface)]">
        {game?.thumbnail_url ? (
          <img
            src={game.thumbnail_url}
            alt={game.title}
            className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-300"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center">
            <Library className="w-10 h-10 text-[var(--text-muted)]" />
          </div>
        )}
      </div>

      <CardHeader className="pb-2">
        <CardTitle className="text-base font-bold text-[var(--text)] font-[family-name:var(--font-space)] line-clamp-1">
          {game?.title || `${t.gamesLibrary.gameFallback}${gameId}`}
        </CardTitle>
      </CardHeader>

      <CardContent className="pt-0 space-y-3">
        {/* Only the desktop app knows what is on this computer. */}
        {hasGames && (
          <Badge variant="outline" className="bg-[var(--surface)] border-[var(--border-color)] text-[var(--text-muted)] text-xs">
            {installed ? `v${installed.version}` : t.gamesLibrary.notInstalled}
          </Badge>
        )}
        {installed && <p className="text-[var(--text-muted)] text-xs truncate">{installed.installDir}</p>}

        <div className="flex flex-col gap-2">
          <Button
            asChild
            variant="outline"
            size="sm"
            className="w-full border-[var(--color-games)]/30 text-[var(--color-games)] hover:bg-[var(--color-games)]/10 rounded-xl"
          >
            <Link href={`/games/${gameId}`}>{t.gamesCatalog.details}</Link>
          </Button>
          <GameInstallControls gameId={gameId} title={game?.title ?? `${t.gamesLibrary.gameFallback}${gameId}`} compact />
        </div>

        {onRemove && !installed && (
          <button
            type="button"
            onClick={async () => setRemoveFailed(!(await onRemove()))}
            className="text-xs text-[var(--text-muted)] underline underline-offset-2 hover:text-[var(--text)]"
          >
            {t.gamesLibrary.remove}
          </button>
        )}
        {removeFailed && <p role="alert" className="text-xs text-red-700 dark:text-red-400">{t.gamesLibrary.removeFailed}</p>}
      </CardContent>
    </Card>
  );
}
