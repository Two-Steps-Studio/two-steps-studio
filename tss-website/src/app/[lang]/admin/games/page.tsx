"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "@/components/locale-link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Gamepad2, ChevronRight } from "lucide-react";
import type { Game } from "@/types/games-records";
import { AdminHeader, AdminState } from "@/components/admin/AdminPage";
import { useLanguage } from "@/hooks/use-translation";

export default function AdminGamesPage() {
  const { t } = useLanguage();
  const [games, setGames] = useState<Game[]>([]);
  const [state, setState] = useState<"loading" | "forbidden" | "error" | "ready">("loading");

  const load = useCallback(async () => {
    try {
      const { isAdmin } = await (await fetch("/api/admin/auth")).json();
      if (!isAdmin) return setState("forbidden");
      const response = await fetch("/api/games");
      if (!response.ok) throw new Error(String(response.status));
      setGames((await response.json()).data || []);
      setState("ready");
    } catch {
      setState("error");
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  if (state !== "ready") return <AdminState state={state} forbidden={t.adminGames.noAccessDescription} retry={load} />;

  return (
    <div className="flex max-w-4xl flex-col gap-6 pb-12">
      <AdminHeader icon={Gamepad2} title={t.adminGames.title}>{t.adminGames.subtitle}</AdminHeader>

        <Card>
          <CardHeader>
            <CardTitle>{t.adminGames.gamesLabel}</CardTitle>
          </CardHeader>
          <CardContent>
            {games.length === 0 ? (
              <div className="text-center py-8 text-[var(--text-muted)]">{t.adminGames.noGames}</div>
            ) : (
              <div className="space-y-3">
                {games.map((game) => (
                  <Link
                    key={game.id}
                    href={`/admin/games/${game.id}/releases`}
                    className="flex flex-wrap items-center justify-between gap-3 p-4 bg-[var(--surface)] rounded-lg border border-[var(--border-color)] hover:bg-[var(--surface-hover)] transition-colors"
                  >
                    <div className="flex min-w-0 items-center gap-4">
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
  );
}
