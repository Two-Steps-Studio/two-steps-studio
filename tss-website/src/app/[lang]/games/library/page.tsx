"use client";

import { useEffect, useState } from "react";
import Link from "@/components/locale-link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Library } from "lucide-react";
import { useHasGamesApi, useGameLibrary } from "@/hooks/use-desktop";
import { GameInstallControls } from "@/components/Games/GameInstallControls";
import type { Game } from "@/types/games-records";
import { useLanguage } from "@/hooks/use-translation";
import { Skeleton } from "@/components/ui/skeleton";
import { SectionHero } from "@/components/projects/SectionHero";
import { IslandSubnav } from "@/components/projects/IslandSubnav";
import { IslandEmpty } from "@/components/projects/IslandEmpty";

export default function GameLibraryPage() {
  const { t } = useLanguage();
  const hasGames = useHasGamesApi();
  const { library, isLoading } = useGameLibrary();
  const [gamesById, setGamesById] = useState<Record<number, Game>>({});

  const gameIds = Object.keys(library);

  useEffect(() => {
    if (gameIds.length === 0) return;
    (async () => {
      try {
        const res = await fetch("/api/games");
        const data = await res.json();
        const map: Record<number, Game> = {};
        for (const g of data.data || []) {
          if (g.id !== undefined) map[g.id] = g;
        }
        setGamesById(map);
      } catch (error) {
        console.error("Failed to fetch games for library:", error);
      }
    })();
  }, [gameIds.length]);

  if (!hasGames) {
    return (
      <div className="container mx-auto max-w-7xl">
        <SectionHero island="games" islandName={t.islandPage.games.title} title={t.gamesLibrary.title} className="mb-10" />
        <IslandSubnav island="games" className="mb-10" />
        <IslandEmpty island="games" title={t.gamesLibrary.desktopOnly}>
          <Button asChild size="lg" className="mt-2">
            <Link href="/download">{t.gamesLibrary.downloadDesktop}</Link>
          </Button>
        </IslandEmpty>
      </div>
    );
  }

  return (
    <div className="container mx-auto max-w-7xl">
      <SectionHero island="games" islandName={t.islandPage.games.title} title={t.gamesLibrary.title} className="mb-10" />
      <IslandSubnav island="games" className="mb-10" />

      {isLoading ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
          {[...Array(8)].map((_, i) => (
            <Card key={i} className="overflow-hidden rounded-2xl border border-[var(--border-color)] bg-[var(--card-bg)]">
              <Skeleton className="aspect-[2/3] w-full" />
              <div className="p-4 space-y-3">
                <Skeleton className="h-5 w-3/4" />
                <div className="flex gap-2">
                  <Skeleton className="h-8 flex-1 rounded-xl" />
                  <Skeleton className="h-8 w-20 rounded-xl" />
                </div>
              </div>
            </Card>
          ))}
        </div>
      ) : gameIds.length === 0 ? (
        <IslandEmpty island="games" title={t.gamesLibrary.emptyTitle} hint={t.gamesLibrary.emptyDesc}>
          <Button asChild size="lg" className="mt-2">
            <Link href="/games">{t.gamesLibrary.browseGames}</Link>
          </Button>
        </IslandEmpty>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
          {gameIds.map((gameId) => {
            const entry = library[gameId];
            const game = gamesById[Number(gameId)];
            return (
              <Card
                key={gameId}
                className="group relative overflow-hidden rounded-2xl border border-[var(--border-color)] bg-[var(--card-bg)] hover:border-[var(--color-games)] transition-all duration-300 hover:-translate-y-1"
              >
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
                  <div className="flex items-center gap-2">
                    <Badge variant="outline" className="bg-[var(--surface)] border-[var(--border-color)] text-[var(--text-muted)] text-xs">
                      v{entry.version}
                    </Badge>
                  </div>
                  <p className="text-[var(--text-muted)] text-xs truncate">{entry.installDir}</p>

                  <div className="flex gap-2">
                    <Button
                      asChild
                      variant="outline"
                      size="sm"
                      className="flex-1 w-full border-[var(--color-games)]/30 text-[var(--color-games)] hover:bg-[var(--color-games)]/10 rounded-xl"
                    >
                      <Link href={`/games/${gameId}`}>{t.gamesCatalog.details}</Link>
                    </Button>
                    {game && <GameInstallControls gameId={game.id!} title={game.title} compact />}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
