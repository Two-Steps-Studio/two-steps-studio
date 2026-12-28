"use client";

import { useEffect, useState } from "react";
import Link from "@/components/locale-link";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useHasGamesApi, useGameLibrary } from "@/hooks/use-desktop";
import { useAccountGames } from "@/hooks/use-account-games";
import { LibraryCard } from "@/components/Games/LibraryCard";
import type { Game } from "@/types/games-records";
import { useLanguage } from "@/hooks/use-translation";
import { Skeleton } from "@/components/ui/skeleton";
import { SectionHero } from "@/components/projects/SectionHero";
import { IslandSubnav } from "@/components/projects/IslandSubnav";
import { IslandEmpty } from "@/components/projects/IslandEmpty";
import { loginHref } from "@/lib/safe-next";

// The games on the player's account plus the ones installed on this
// computer (they differ for a game installed before accounts had a library).
export default function GameLibraryPage() {
  const { t } = useLanguage();
  const hasGames = useHasGamesApi();
  const { library, isLoading } = useGameLibrary();
  const account = useAccountGames();
  const [gamesById, setGamesById] = useState<Record<number, Game>>({});

  const gameIds = [...new Set([...Object.keys(library).map(Number), ...account.gameIds])];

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

  return (
    <div className="container mx-auto max-w-7xl">
      <SectionHero island="games" scene="library" islandName={t.islandPage.games.title} title={t.gamesLibrary.title} className="mb-10" />
      <IslandSubnav island="games" className="mb-10" />

      {gameIds.length > 0 ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
          {gameIds.map((gameId) => (
            <LibraryCard
              key={gameId}
              gameId={gameId}
              game={gamesById[gameId]}
              installed={library[gameId]}
              onRemove={account.gameIds.includes(gameId) ? () => account.remove(gameId) : undefined}
            />
          ))}
        </div>
      ) : isLoading || account.status === "loading" ? (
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
      ) : account.status === "signed-out" ? (
        <IslandEmpty island="games" title={t.gamesLibrary.signedOut}>
          <Button asChild size="lg" className="mt-2">
            <Link href={loginHref("/games/library")}>{t.gamesLibrary.signIn}</Link>
          </Button>
        </IslandEmpty>
      ) : account.status === "unavailable" && !hasGames ? (
        <IslandEmpty island="games" title={t.gamesLibrary.desktopOnly}>
          <Button asChild size="lg" className="mt-2">
            <Link href="/download">{t.gamesLibrary.downloadDesktop}</Link>
          </Button>
        </IslandEmpty>
      ) : (
        <IslandEmpty island="games" title={t.gamesLibrary.emptyTitle} hint={t.gamesLibrary.emptyDesc}>
          <Button asChild size="lg" className="mt-2">
            <Link href="/games">{t.gamesLibrary.browseGames}</Link>
          </Button>
        </IslandEmpty>
      )}
    </div>
  );
}
