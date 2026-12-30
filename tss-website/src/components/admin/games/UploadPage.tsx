"use client";

import { useState } from "react";
import { ArrowLeft, Gamepad2 } from "lucide-react";
import { AdminHeader, AdminState } from "@/components/admin/AdminPage";
import Link from "@/components/locale-link";
import { useAdminGames } from "@/hooks/use-admin-games";
import { UploadForm } from "./UploadForm";
import { UploadResult } from "./UploadResult";

/** /admin/games/new (no gameId) and /admin/games/[gameId]/releases/new. */
export function UploadPage({ gameId }: { gameId?: number }) {
  const { games, state, load } = useAdminGames();
  const [doneId, setDoneId] = useState<number | null>(null);
  if (state !== "ready") return <AdminState state={state} retry={load} />;

  const game = games.find((g) => g.id === gameId);
  const done = games.find((g) => g.id === doneId);
  const finish = async (id: number) => {
    await load();
    setDoneId(id);
  };

  return (
    <div className="flex max-w-4xl flex-col gap-6 pb-12">
      <Link href="/admin/games" className="inline-flex items-center gap-2 self-start text-sm text-muted-foreground hover:text-[var(--text)]">
        <ArrowLeft className="size-4" aria-hidden /> Wszystkie gry
      </Link>
      {gameId !== undefined && !game ? <p>Nie ma takiej gry. Mogła zostać usunięta.</p> : (
        <>
          <AdminHeader icon={Gamepad2} title={game ? "Nowa wersja" : "Nowa gra"}>{game ? game.title : "Dla gry, której nie ma jeszcze na stronie."}</AdminHeader>
          {done ? <UploadResult game={done} onChange={load} /> : <UploadForm game={game} onDone={finish} />}
        </>
      )}
    </div>
  );
}
