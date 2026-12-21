import type { ManagedRole, RoleMapping, StudioMember } from "@/lib/members";

export interface MembersData {
  members: StudioMember[];
  teams: { id: string; slug: string; name: string; kind: "department" | "company" }[];
  mappings: RoleMapping[];
  guildRoles: { id: string; name: string }[];
  mappingsMissing?: boolean;
  missing?: boolean;
  viewer: { id: string; isOwner: boolean };
}

export const ROLE_LABEL: Record<ManagedRole, string> = { ADMIN: "Admin", MODERATOR: "Moderator" };

/** null on success, otherwise the message to show. */
export async function sendJson(url: string, method: string, body?: unknown): Promise<{ error: string | null; queued?: boolean }> {
  const res = await fetch(url, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) return { error: (data?.error as string) || "Nie udało się zapisać." };
  return { error: null, queued: data?.queued };
}

export const syncNote = (queued?: boolean) =>
  queued === false
    ? "Zapisane na stronie, ale bot nie dostał polecenia: wklej src/db/rebuild-all.sql w Supabase."
    : "Zapisane. Bot zmieni role na Discordzie w ciągu minuty.";
