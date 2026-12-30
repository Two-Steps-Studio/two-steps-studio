import { CheckCircle2, CircleDashed, EyeOff } from "lucide-react";
import { availability, type AdminGame } from "@/lib/game-availability";

/** One line: can players download this game right now. */
export function PlayersStatus({ game }: { game: AdminGame }) {
  const state = availability(game);
  if (state === "live") {
    return (
      <p className="flex items-center gap-2 text-sm font-semibold text-green-800 dark:text-green-300">
        <CheckCircle2 className="size-4 shrink-0" aria-hidden /> Gracze pobierają wersję {game.current!.version}
      </p>
    );
  }
  const Icon = state === "hidden" ? EyeOff : CircleDashed;
  return (
    <p className="flex items-center gap-2 text-sm text-muted-foreground">
      <Icon className="size-4 shrink-0" aria-hidden />
      {state === "hidden" ? `Wersja ${game.current!.version} czeka, gra jest ukryta` : "Nie ma jeszcze czego pobrać"}
    </p>
  );
}
