"use client";

import { Gamepad2, Plus, Upload } from "lucide-react";
import { AdminHeader, AdminState } from "@/components/admin/AdminPage";
import { PlayersStatus } from "@/components/admin/games/PlayersStatus";
import Link from "@/components/locale-link";
import { Button } from "@/components/ui/button";
import { useAdminGames } from "@/hooks/use-admin-games";

export default function AdminGamesPage() {
  const { games, state, load } = useAdminGames();
  if (state !== "ready") return <AdminState state={state} retry={load} />;

  return (
    <div className="flex max-w-4xl flex-col gap-6 pb-12">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <AdminHeader icon={Gamepad2} title="Wrzucanie gier">Co gracze mogą teraz pobrać z aplikacji.</AdminHeader>
        <Button asChild><Link href="/admin/games/new"><Plus className="size-4" aria-hidden /> Wrzuć nową grę</Link></Button>
      </div>

      {games.length === 0 ? <p className="py-8 text-muted-foreground">Nie ma jeszcze żadnej gry.</p> : (
        <ul className="border-t border-[var(--border-color)]">
          {games.map((game) => (
            <li key={game.id} className="flex flex-wrap items-center gap-x-4 gap-y-3 border-b border-[var(--border-color)] py-4">
              {game.thumbnail_url
                ? <img src={game.thumbnail_url} alt="" className="size-12 rounded-lg object-cover" />
                : <div aria-hidden className="grid size-12 place-items-center rounded-lg bg-games-bg font-bold text-games-ink">{game.title[0]?.toUpperCase()}</div>}
              <div className="flex min-w-0 flex-1 basis-52 flex-col gap-1">
                <h2 className="break-words text-lg">{game.title}</h2>
                <PlayersStatus game={game} />
              </div>
              <div className="flex flex-wrap gap-2">
                <Button asChild size="sm">
                  <Link href={`/admin/games/${game.id}/releases/new`} aria-label={`Wrzuć nową wersję: ${game.title}`}>
                    <Upload className="size-4" aria-hidden /> {game.current ? "Nowa wersja" : "Wrzuć pliki gry"}
                  </Link>
                </Button>
                <Button asChild size="sm" variant="outline"><Link href={`/admin/games/${game.id}/releases`}>Historia</Link></Button>
                <Button asChild size="sm" variant="outline"><Link href={`/dev/games?edit=${game.id}`}>Opis i okładka</Link></Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
