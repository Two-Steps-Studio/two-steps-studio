"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import type { ManagedRole } from "@/lib/members";
import type { TeamRole } from "@/lib/teams";
import { ROLE_LABEL, sendJson, syncNote, type MembersData } from "./members-api";

const select = "h-9 rounded-md border border-[var(--border-color)] bg-[var(--card-bg)] px-2 text-sm";

// Actions for the selected people. The route re-checks who may do what
// (ADMIN role and sending admins away are the Owner's).
export function BulkBar({ ids, teams, isOwner, onDone }: {
  ids: string[];
  teams: MembersData["teams"];
  isOwner: boolean;
  onDone: (message: string, error?: boolean) => void;
}) {
  const [teamId, setTeamId] = useState(teams[0]?.id ?? "");
  const [teamRole, setTeamRole] = useState<TeamRole>("member");
  const [busy, setBusy] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const roles: ManagedRole[] = isOwner ? ["MODERATOR", "ADMIN"] : ["MODERATOR"];

  const run = async (body: Record<string, unknown>) => {
    setBusy(true);
    const { error, queued } = await sendJson("/api/admin/members", "POST", { user_ids: ids, ...body });
    setBusy(false);
    onDone(error ?? syncNote(queued), !!error);
  };

  return (
    <section aria-label="Akcje dla zaznaczonych" className="glass z-10 flex md:sticky md:bottom-4 flex-col gap-3 rounded-[var(--radius-card)] p-4">
      <p className="text-sm font-semibold">Zaznaczone: {ids.length}</p>
      <div className="flex flex-wrap items-center gap-2">
        <select value={teamId} onChange={(e) => setTeamId(e.target.value)} className={select} aria-label="Dział">
          {teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select>
        <select value={teamRole} onChange={(e) => setTeamRole(e.target.value as TeamRole)} className={select} aria-label="Funkcja w dziale">
          <option value="member">Członek</option>
          <option value="lead">Szef działu</option>
        </select>
        <Button size="sm" disabled={busy} onClick={() => run({ action: "admit", team_id: teamId, role: teamRole })}>Przyjmij do studia</Button>
        <Button size="sm" variant="outline" disabled={busy} onClick={() => run({ action: "team_set", team_id: teamId, role: teamRole })}>Dodaj do działu</Button>
        <Button size="sm" variant="outline" disabled={busy} onClick={() => run({ action: "team_remove", team_id: teamId })}>Usuń z działu</Button>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {roles.map((role) => (
          <span key={role} className="flex flex-wrap gap-1">
            <Button size="sm" variant="outline" disabled={busy} onClick={() => run({ action: "role_set", role, on: true })}>Nadaj: {ROLE_LABEL[role]}</Button>
            <Button size="sm" variant="outline" disabled={busy} onClick={() => run({ action: "role_set", role, on: false })}>Odbierz: {ROLE_LABEL[role]}</Button>
          </span>
        ))}
        <Button size="sm" variant="destructive" disabled={busy} onClick={() => setConfirmLeave(true)}>Odejście ze studia</Button>
      </div>
      <p className="text-xs text-muted-foreground">
        „Przyjmij do studia” dodaje do działu, nadaje rolę na Discordzie i wysyła wiadomość powitalną od bota.
      </p>

      <AlertDialog open={confirmLeave} onOpenChange={setConfirmLeave}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Wypisać {ids.length === 1 ? "tę osobę" : `${ids.length} osób`} ze studia?</AlertDialogTitle>
            <AlertDialogDescription>
              Znikną ze wszystkich działów, stracą role Admin i Moderator oraz role działów na Discordzie. Konto, poziom i monety zostają.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Anuluj</AlertDialogCancel>
            <AlertDialogAction onClick={() => run({ action: "leave" })}>Wypisz</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
