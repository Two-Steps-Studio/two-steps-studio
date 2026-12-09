"use client";

import { useState } from "react";

export interface GuildChannel { id: string; name: string; type: "text" | "voice"; }
export interface GuildRole { id: string; name: string; }

// Lets an admin pick a real channel/role by name instead of copy-pasting a
// raw Discord ID - falls back to manual entry when the guild_channels/
// guild_roles sync hasn't run yet (or for anything the sync missed).
export function DiscordIdPicker({
  value,
  onChange,
  options,
  kind,
}: {
  value: string;
  onChange: (v: string) => void;
  options: { id: string; name: string }[];
  kind: "channel" | "role";
}) {
  // null = no explicit user choice yet -> auto-follow whether options are
  // loaded. Without this, a plain useState(options.length === 0) freezes at
  // its mount-time value: options arrive async (guild-options fetch), so the
  // field stayed stuck in manual-ID mode forever even after the list loaded,
  // defeating the whole picker unless the user noticed the small toggle link.
  const [userToggled, setUserToggled] = useState<boolean | null>(null);
  const manualMode = userToggled !== null ? userToggled : options.length === 0;
  const prefix = kind === "channel" ? "#" : "@";
  const valueMatchesOption = options.some((o) => o.id === value);

  return (
    <div className="space-y-1">
      {manualMode ? (
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="ID (np. 1234567890123456)"
          className="w-full rounded-md border border-[var(--border-color)] bg-[var(--bg)] px-3 py-2 text-sm outline-none focus:border-[var(--color-general)]"
        />
      ) : (
        <select
          value={valueMatchesOption ? value : ""}
          onChange={(e) => onChange(e.target.value)}
          className="w-full rounded-md border border-[var(--border-color)] bg-[var(--bg)] px-3 py-2 text-sm outline-none focus:border-[var(--color-general)]"
        >
          <option value="">— wybierz —</option>
          {options.map((o) => (
            <option key={o.id} value={o.id}>{prefix}{o.name}</option>
          ))}
        </select>
      )}
      {!manualMode && value && !valueMatchesOption && (
        <p className="text-xs text-amber-500">
          Obecnie ustawione ID: {value} (nie widnieje na liście — kanał/rola mógł zostać usunięty lub zmieniony)
        </p>
      )}
      {options.length > 0 && (
        <button
          type="button"
          onClick={() => setUserToggled(!manualMode)}
          className="text-xs text-ocean-ink hover:underline"
        >
          {manualMode ? "Wybierz z listy" : "Wpisz ID ręcznie"}
        </button>
      )}
    </div>
  );
}

