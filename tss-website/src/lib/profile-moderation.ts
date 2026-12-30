// Changing someone's inappropriate nick or taking down their picture
// (add-profile-moderation.sql). No server imports: the panel, the route and
// the profile form share these.

/** Codes, not texts: the person reads the reason in their own language (inbox.moderationReasons). */
export const PROFILE_REASONS = {
  offensive: "Obraźliwe lub wulgarne",
  nsfw: "Treści 18+",
  impersonation: "Podszywanie się pod kogoś",
  spam: "Reklama lub spam",
  other: "Inny powód",
} as const;
export type ProfileReason = keyof typeof PROFILE_REASONS;

/** How long the person cannot change it back; null = until a moderator lifts it. */
export const LOCK_CHOICES: { days: number | null; label: string }[] = [
  { days: 0, label: "od razu" },
  { days: 7, label: "po 7 dniach" },
  { days: 30, label: "po 30 dniach" },
  { days: null, label: "dopiero, gdy zdejmiesz blokadę" },
];

export interface ModeratedProfile {
  id: string;
  username: string | null;
  handle: string | null;
  avatar_url: string | null;
  nick_locked_until: string | null;
  avatar_locked_until: string | null;
}

export const NICK_MIN = 2;
export const NICK_MAX = 32;
export const NOTE_MAX = 200;

/** null = not locked, "forever" = until a moderator lifts it, otherwise when it ends. */
export function lockedUntil(value: string | null | undefined, now = Date.now()): Date | "forever" | null {
  if (!value) return null;
  if (value === "infinity") return "forever"; // how Postgres writes it in JSON
  const end = new Date(value);
  return end.getTime() > now ? end : null;
}

export type ProfileModeration = {
  userId: string; nick: string | null; removeAvatar: boolean; lockDays: number | null; reason: ProfileReason; note: string | null;
};

export function parseProfileModeration(body: unknown): ProfileModeration | { error: string } {
  const b = (body ?? {}) as Record<string, unknown>;
  const userId = typeof b.user_id === "string" ? b.user_id : "";
  if (!userId || userId.length > 64) return { error: "Nie wybrano osoby" };
  const nick = typeof b.nick === "string" ? b.nick.trim() : null;
  if (nick !== null && (nick.length < NICK_MIN || nick.length > NICK_MAX)) {
    return { error: `Nowy nick musi mieć od ${NICK_MIN} do ${NICK_MAX} znaków` };
  }
  const removeAvatar = b.remove_avatar === true;
  if (nick === null && !removeAvatar) return { error: "Wybierz, co zmienić: nick albo profilowe" };
  if (typeof b.reason !== "string" || !Object.hasOwn(PROFILE_REASONS, b.reason)) return { error: "Podaj powód" };
  const reason = b.reason as ProfileReason;
  const note = typeof b.note === "string" ? b.note.trim() || null : null;
  if (note && note.length > NOTE_MAX) return { error: `Dopisek może mieć do ${NOTE_MAX} znaków` };
  if (reason === "other" && !note) return { error: "Przy innym powodzie napisz, o co chodzi" };
  if (!LOCK_CHOICES.some((c) => c.days === b.lock_days)) return { error: "Wybierz, kiedy osoba może to zmienić" };
  return { userId, nick, removeAvatar, lockDays: b.lock_days as number | null, reason, note };
}

/** The file behind an uploaded picture, only when it sits in that person's own folder. */
export function uploadedAvatarPath(url: string | null, userId: string): string | null {
  const path = url?.split("/storage/v1/object/public/avatars/")[1]?.split("?")[0];
  return path?.startsWith(`${userId}/`) && !path.includes("..") ? path : null;
}
