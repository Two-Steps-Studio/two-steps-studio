"use client";

import { useState } from "react";
import { Megaphone, Gavel } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { DiscordIdPicker, type GuildChannel } from "./DiscordIdPicker";
import type { BotCommandType } from "@/lib/bot-commands";

const field =
  "w-full rounded-md border border-[var(--border-color)] bg-[var(--bg)] px-3 py-2 text-sm outline-none focus:border-[var(--color-general)]";

// Queue one command for the bot; the API validates (src/lib/bot-commands.ts).
function useQueue(onQueued: () => void) {
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [queued, setQueued] = useState(false);

  const send = async (type: BotCommandType, payload: Record<string, unknown>, runAt?: string) => {
    setError(null);
    setQueued(false);
    setSending(true);
    try {
      const res = await fetch("/api/admin/bot-commands", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type, payload, run_at: runAt }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Nie udało się dodać do kolejki.");
        return false;
      }
      setQueued(true);
      onQueued();
      return true;
    } catch {
      setError("Błąd połączenia.");
      return false;
    } finally {
      setSending(false);
    }
  };
  return { send, sending, error, queued };
}

function Status({ error, queued }: { error: string | null; queued: boolean }) {
  if (error) return <p role="alert" className="text-sm text-red-600">{error}</p>;
  if (queued) return <p className="text-sm text-[var(--text-muted)]">W kolejce - bot wykona to w ciągu minuty.</p>;
  return null;
}

export function AnnouncementForm({ onQueued, channels }: { onQueued: () => void; channels: GuildChannel[] }) {
  const [channelId, setChannelId] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [color, setColor] = useState("#1bbdbd");
  const [sendAt, setSendAt] = useState(""); // datetime-local, the admin's own time zone
  const q = useQueue(onQueued);

  const submit = async () => {
    const runAt = sendAt ? new Date(sendAt).toISOString() : undefined;
    if (await q.send("announcement", { channel_id: channelId.trim(), title, description, color }, runAt)) {
      setTitle("");
      setDescription("");
      setSendAt("");
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Megaphone size={16} aria-hidden="true" /> Ogłoszenie na kanał
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <label className="block space-y-1">
          <span className="text-xs text-[var(--text-muted)]">Kanał</span>
          <DiscordIdPicker value={channelId} onChange={setChannelId} options={channels} kind="channel" />
        </label>
        <label className="block space-y-1">
          <span className="text-xs text-[var(--text-muted)]">Tytuł (opcjonalny)</span>
          <input type="text" maxLength={256} value={title} onChange={(e) => setTitle(e.target.value)} className={field} />
        </label>
        <label className="block space-y-1">
          <span className="text-xs text-[var(--text-muted)]">Treść (markdown Discorda, bez pingów @everyone)</span>
          <textarea rows={5} maxLength={4000} value={description} onChange={(e) => setDescription(e.target.value)} className={field} />
        </label>
        <label className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
          Kolor paska
          <input type="color" value={color} onChange={(e) => setColor(e.target.value)} className="h-8 w-12 rounded border border-[var(--border-color)] bg-transparent" />
        </label>
        <label className="block space-y-1">
          <span className="text-xs text-[var(--text-muted)]">Wyślij o (puste = od razu)</span>
          <input type="datetime-local" value={sendAt} onChange={(e) => setSendAt(e.target.value)} className={field} />
        </label>
        <Status error={q.error} queued={q.queued} />
        <Button onClick={submit} disabled={q.sending || !channelId.trim() || !description.trim()}>
          {q.sending ? "Wysyłanie..." : sendAt ? "Zaplanuj ogłoszenie" : "Wyślij ogłoszenie"}
        </Button>
      </CardContent>
    </Card>
  );
}

const MOD_ACTIONS: { type: BotCommandType; label: string; confirm: string }[] = [
  { type: "mod_warn", label: "Ostrzeżenie", confirm: "Ostrzec" },
  { type: "mod_timeout", label: "Wyciszenie", confirm: "Wyciszyć" },
  { type: "mod_ban", label: "Ban", confirm: "Zbanować" },
  { type: "mod_unban", label: "Odbanowanie", confirm: "Odbanować" },
];

export function ModerationForm({ onQueued, initialUserId = "" }: { onQueued: () => void; initialUserId?: string }) {
  const [type, setType] = useState<BotCommandType>("mod_warn");
  const [userId, setUserId] = useState(initialUserId);
  const [reason, setReason] = useState("");
  const [minutes, setMinutes] = useState(60);
  const [armed, setArmed] = useState(false);
  const q = useQueue(onQueued);
  const action = MOD_ACTIONS.find((a) => a.type === type)!;

  // Ban/unban take a second click: they act on someone's account right away.
  const submit = async () => {
    if ((type === "mod_ban" || type === "mod_unban") && !armed) return setArmed(true);
    setArmed(false);
    const payload: Record<string, unknown> = { user_id: userId.trim(), reason };
    if (type === "mod_timeout") payload.minutes = minutes;
    if (await q.send(type, payload)) setReason("");
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Gavel size={16} aria-hidden="true" /> Moderacja
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <div role="radiogroup" aria-label="Akcja" className="flex flex-wrap gap-2">
          {MOD_ACTIONS.map((a) => (
            <button
              key={a.type}
              type="button"
              role="radio"
              aria-checked={type === a.type}
              onClick={() => { setType(a.type); setArmed(false); }}
              className={`rounded-full border px-3 py-1 text-sm transition-colors ${
                type === a.type
                  ? "border-[var(--text)] bg-[var(--text)] text-[var(--bg)]"
                  : "border-[var(--border-color)] text-[var(--text-muted)] hover:text-[var(--text)]"
              }`}
            >
              {a.label}
            </button>
          ))}
        </div>
        <label className="block space-y-1">
          <span className="text-xs text-[var(--text-muted)]">ID użytkownika Discord (widać w zakładce Userzy)</span>
          <input type="text" inputMode="numeric" value={userId} onChange={(e) => setUserId(e.target.value)} placeholder="np. 123456789012345678" className={field} />
        </label>
        {type === "mod_timeout" && (
          <label className="block space-y-1">
            <span className="text-xs text-[var(--text-muted)]">Na ile minut (max 28 dni = 40320)</span>
            <input type="number" min={1} max={40320} value={minutes} onChange={(e) => setMinutes(parseInt(e.target.value) || 1)} className={field} />
          </label>
        )}
        <label className="block space-y-1">
          <span className="text-xs text-[var(--text-muted)]">Powód (trafi do logu moderacji)</span>
          <input type="text" maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} className={field} />
        </label>
        <Status error={q.error} queued={q.queued} />
        <Button
          variant={armed ? "destructive" : "default"}
          onClick={submit}
          disabled={q.sending || !userId.trim() || !reason.trim()}
        >
          {q.sending ? "Wysyłanie..." : armed ? `Na pewno? ${action.confirm}` : action.confirm}
        </Button>
      </CardContent>
    </Card>
  );
}
