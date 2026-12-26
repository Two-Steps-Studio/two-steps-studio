"use client";

import { use, useCallback, useEffect, useState } from "react";
import Link from "@/components/locale-link";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Gamepad2, Plus, Archive, Star } from "lucide-react";
import { askConfirm } from "@/components/ui/confirm";
import { toast } from "sonner";
import { AdminHeader, AdminState } from "@/components/admin/AdminPage";
import type { GameRelease } from "@/types/game-distribution";

function formatBytes(bytes: number): string {
  if (!bytes) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  let value = bytes;
  let unitIndex = 0;
  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }
  return `${value.toFixed(1)} ${units[unitIndex]}`;
}

const STATUS_LABEL: Record<string, string> = {
  draft: "Szkic",
  published: "Opublikowane",
  archived: "Zarchiwizowane",
};

export default function AdminGameReleasesPage({ params }: { params: Promise<{ gameId: string }> }) {
  const { gameId } = use(params);
  const [releases, setReleases] = useState<GameRelease[]>([]);
  const [state, setState] = useState<"loading" | "forbidden" | "error" | "ready">("loading");

  const load = useCallback(async () => {
    try {
      const { isAdmin } = await (await fetch("/api/admin/auth")).json();
      if (!isAdmin) return setState("forbidden");
      const response = await fetch(`/api/admin/games/${gameId}/releases`);
      if (!response.ok) throw new Error(String(response.status));
      setReleases((await response.json()).data || []);
      setState("ready");
    } catch {
      setState("error");
    }
  }, [gameId]);
  useEffect(() => { load(); }, [load]);

  const archiveRelease = async (releaseId: string) => {
    if (!(await askConfirm({ title: "Zarchiwizować to wydanie?", description: "Pliki w Storage nie zostaną usunięte.", action: "Zarchiwizuj" }))) return;
    const res = await fetch(`/api/admin/games/releases/${releaseId}`, { method: "DELETE" }).catch(() => null);
    if (!res?.ok) return void toast.error("Nie udało się zarchiwizować wydania.");
    load();
  };

  if (state !== "ready") return <AdminState state={state} retry={load} />;

  return (
    <div className="flex max-w-4xl flex-col gap-6 pb-12">
        <Link href="/admin/games" className="inline-flex items-center gap-2 self-start text-[var(--text-muted)] hover:text-[var(--text)] text-sm">
          <ArrowLeft className="w-4 h-4" /> Wszystkie gry
        </Link>

        <div className="flex flex-wrap items-start justify-between gap-4">
          <AdminHeader icon={Gamepad2} title="Historia wydań">Buildy tej gry, najnowsze na górze.</AdminHeader>
          <Button asChild className="gap-2">
            <Link href={`/admin/games/${gameId}/releases/new`}>
              <Plus className="w-4 h-4" /> Nowe wydanie
            </Link>
          </Button>
        </div>

        <Card>
          <CardContent className="pt-6">
            {releases.length === 0 ? (
              <div className="text-center py-8 text-[var(--text-muted)]">Brak wydań - opublikuj pierwsze</div>
            ) : (
              <div className="space-y-3">
                {releases.map((release) => (
                  <div
                    key={release.id}
                    className="flex flex-wrap items-center justify-between gap-3 p-4 bg-[var(--surface)] rounded-lg border border-[var(--border-color)]"
                  >
                    <div>
                      <div className="text-[var(--text)] font-medium flex flex-wrap items-center gap-2">
                        v{release.version}
                        <Badge variant="outline" className="bg-[var(--surface-hover)] border-[var(--border-color)] text-[var(--text)] text-xs">
                          {release.platform}
                        </Badge>
                        {release.is_current && (
                          <Badge className="bg-yellow-600 text-xs gap-1">
                            <Star className="w-3 h-3" /> Aktualna
                          </Badge>
                        )}
                      </div>
                      <div className="text-[var(--text-muted)] text-sm mt-1">
                        {STATUS_LABEL[release.status] || release.status} • {release.file_count} plików • {formatBytes(release.total_size_bytes)}
                        {release.published_at && ` • opublikowano ${new Date(release.published_at).toLocaleString("pl-PL")}`}
                      </div>
                      {release.release_notes && (
                        <div className="text-[var(--text-muted)] text-sm mt-1 max-w-xl">{release.release_notes}</div>
                      )}
                    </div>
                    {release.status !== "archived" && (
                      <Button
                        variant="outline"
                        size="sm"
                        className="gap-2 bg-[var(--surface-hover)] border-[var(--border-color)] text-[var(--text)] hover:bg-[var(--surface-hover)]"
                        onClick={() => archiveRelease(release.id)}
                      >
                        <Archive className="w-4 h-4" /> Archiwizuj
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
    </div>
  );
}
