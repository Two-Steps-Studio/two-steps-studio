"use client";

import { useState, useEffect } from "react";
import Link from "@/components/locale-link";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Shield, Gamepad2, ChevronRight } from "lucide-react";
import type { Game } from "@/types/games-records";
import { useLanguage } from "@/hooks/use-translation";

export default function AdminGamesPage() {
  const { t } = useLanguage();
  const [games, setGames] = useState<Game[]>([]);
  const [loading, setLoading] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const [checkedAdmin, setCheckedAdmin] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const response = await fetch("/api/admin/auth");
        const data = await response.json();
        setIsAdmin(data.isAdmin || false);
      } catch (error) {
        console.error("Failed to check admin status:", error);
      } finally {
        setCheckedAdmin(true);
      }
    })();
  }, []);

  useEffect(() => {
    if (!isAdmin) return;
    (async () => {
      setLoading(true);
      try {
        const response = await fetch("/api/games");
        const data = await response.json();
        setGames(data.data || []);
      } catch (error) {
        console.error("Failed to fetch games:", error);
      } finally {
        setLoading(false);
      }
    })();
  }, [isAdmin]);

  if (checkedAdmin && !isAdmin) {
    return (
      <div className="min-h-screen p-8">
        <Card className="max-w-md mx-auto mt-20">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Shield className="w-5 h-5" />
              {t.adminGames.noAccessTitle}
            </CardTitle>
            <CardDescription>
              {t.adminGames.noAccessDescription}
            </CardDescription>
          </CardHeader>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen p-8">
      <div className="max-w-5xl mx-auto">
        <div className="mb-8">
          <h1 className="text-4xl font-bold text-[var(--text)] mb-2 flex items-center gap-3">
            <Gamepad2 className="w-8 h-8 shrink-0" />
            {t.adminGames.title}
          </h1>
          <p className="text-[var(--text-muted)]">{t.adminGames.subtitle}</p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>{t.adminGames.gamesLabel}</CardTitle>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="text-center py-8 text-[var(--text-muted)]">{t.devCrudCommon.loading}</div>
            ) : games.length === 0 ? (
              <div className="text-center py-8 text-[var(--text-muted)]">{t.adminGames.noGames}</div>
            ) : (
              <div className="space-y-3">
                {games.map((game) => (
                  <Link
                    key={game.id}
                    href={`/admin/games/${game.id}/releases`}
                    className="flex items-center justify-between p-4 bg-[var(--surface)] rounded-lg border border-[var(--border-color)] hover:bg-[var(--surface-hover)] transition-colors"
                  >
                    <div className="flex items-center gap-4">
                      {game.thumbnail_url ? (
                        <img src={game.thumbnail_url} alt={game.title} className="w-12 h-12 rounded object-cover" />
                      ) : (
                        <div className="w-12 h-12 rounded bg-games-bg text-games-ink flex items-center justify-center font-bold">
                          {game.title[0]?.toUpperCase()}
                        </div>
                      )}
                      <div>
                        <div className="text-[var(--text)] font-medium">{game.title}</div>
                        <div className="text-[var(--text-muted)] text-sm">{game.developer || "-"}</div>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <Badge variant="outline" className="bg-[var(--surface-hover)] border-[var(--border-color)] text-[var(--text)]">
                        {t.devGamesAdmin.statuses[game.status as keyof typeof t.devGamesAdmin.statuses] ?? game.status}
                      </Badge>
                      <ChevronRight className="w-4 h-4 text-[var(--text-muted)]" />
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
