"use client";

import { useState } from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ROLE_LABEL, sendJson, type MembersData } from "./members-api";

const select = "h-9 rounded-md border border-[var(--border-color)] bg-[var(--card-bg)] px-2 text-sm";

// Which Discord role stands for which department or site role. Set once by
// the Owner; adding one merges who already holds it on both sides.
export function RoleMappings({ data, isOwner, onDone }: {
  data: MembersData;
  isOwner: boolean;
  onDone: (message: string, error?: boolean) => void;
}) {
  const [roleId, setRoleId] = useState("");
  const [target, setTarget] = useState("");
  const roleName = new Map(data.guildRoles.map((r) => [r.id, r.name]));
  const teamName = new Map(data.teams.map((t) => [t.id, t.name]));
  const used = new Set(data.mappings.map((m) => m.discord_role_id));

  const label = (m: MembersData["mappings"][number]) =>
    m.global_role ? `Rola strony: ${ROLE_LABEL[m.global_role]}` : `${teamName.get(m.team_id!) ?? "?"}: ${m.team_role === "lead" ? "szef działu" : "członkowie"}`;

  const add = async () => {
    const [kind, a, b] = target.split(":");
    const body = kind === "global" ? { discord_role_id: roleId, global_role: a } : { discord_role_id: roleId, team_id: a, team_role: b };
    const { error } = await sendJson("/api/admin/role-mappings", "POST", body);
    if (!error) { setRoleId(""); setTarget(""); }
    onDone(error ?? "Dodane. Bot połączy osoby z tą rolą na Discordzie i na stronie w ciągu minuty.", !!error);
  };

  if (data.mappingsMissing) {
    return <p className="glass rounded-[var(--radius-card)] p-4 text-sm">Role działów zadziałają po wklejeniu src/db/rebuild-all.sql w Supabase.</p>;
  }

  return (
    <section aria-labelledby="mappings" className="glass flex flex-col gap-3 rounded-[var(--radius-card)] p-4">
      <h2 id="mappings" className="text-xl">Role na Discordzie</h2>
      <p className="text-sm text-muted-foreground">
        Kto ma tu dział albo rolę, dostaje przypisaną rolę na Discordzie, a kto dostanie ją na Discordzie, pojawia się tu. Obowiązuje ostatnia zmiana.
      </p>
      <ul className="flex flex-col gap-1">
        {data.mappings.length === 0 && <li className="text-sm text-muted-foreground">Nic jeszcze nie przypisano.</li>}
        {data.mappings.map((m) => (
          <li key={m.discord_role_id} className="flex items-center justify-between gap-2 border-b border-[var(--border-color)] py-1 text-sm">
            <span><strong>@{roleName.get(m.discord_role_id) ?? m.discord_role_id}</strong> = {label(m)}</span>
            {isOwner && (
              <button
                type="button"
                aria-label={`Usuń przypisanie ${roleName.get(m.discord_role_id) ?? ""}`}
                className="rounded-full p-1 hover:bg-[var(--card-bg)]"
                onClick={async () => {
                  const { error } = await sendJson(`/api/admin/role-mappings?role=${m.discord_role_id}`, "DELETE");
                  onDone(error ?? "Usunięte. Role na Discordzie zostają, bot przestaje je pilnować.", !!error);
                }}
              >
                <X className="size-3.5" aria-hidden />
              </button>
            )}
          </li>
        ))}
      </ul>
      {isOwner ? (
        <div className="flex flex-wrap items-center gap-2">
          <select value={roleId} onChange={(e) => setRoleId(e.target.value)} className={select} aria-label="Rola na Discordzie">
            <option value="">Rola na Discordzie</option>
            {data.guildRoles.filter((r) => !used.has(r.id)).map((r) => <option key={r.id} value={r.id}>@{r.name}</option>)}
          </select>
          <select value={target} onChange={(e) => setTarget(e.target.value)} className={select} aria-label="Miejsce w studiu">
            <option value="">Oznacza…</option>
            {data.teams.flatMap((t) => [
              <option key={`${t.id}m`} value={`team:${t.id}:member`}>{t.name}: członkowie</option>,
              <option key={`${t.id}l`} value={`team:${t.id}:lead`}>{t.name}: szef działu</option>,
            ])}
            <option value="global:MODERATOR">Rola strony: Moderator</option>
            <option value="global:ADMIN">Rola strony: Admin</option>
          </select>
          <Button size="sm" disabled={!roleId || !target} onClick={add}>Przypisz</Button>
        </div>
      ) : (
        <p className="text-xs text-muted-foreground">Przypisania zmienia Owner.</p>
      )}
    </section>
  );
}
