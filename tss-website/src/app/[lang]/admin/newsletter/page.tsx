"use client";

import { useCallback, useEffect, useState } from "react";
import { Mail, Send } from "lucide-react";
import { AdminHeader, AdminState } from "@/components/admin/AdminPage";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

type Entry = { id: number; slug: string; title: string; published_at: string };
type Data = { subscribers: number; entries: Entry[]; mailReady: boolean };

// Admin-only (the API checks the role): send a published Journal entry to
// every newsletter subscriber. The first click arms the button, the second
// sends - nothing records past sends, so a stray click must not mail
// everyone twice.
export default function AdminNewsletterPage() {
  const [data, setData] = useState<Data | null>(null);
  const [state, setState] = useState<"loading" | "forbidden" | "error">("loading");
  const [armed, setArmed] = useState<number | null>(null);
  const [sending, setSending] = useState(false);

  const load = useCallback(() => {
    fetch("/api/admin/newsletter")
      .then(async (res) => {
        if (res.status === 401 || res.status === 403) return setState("forbidden");
        if (!res.ok) throw new Error(String(res.status));
        setData(await res.json());
      })
      .catch(() => setState("error"));
  }, []);
  useEffect(load, [load]);

  const send = async (entry: Entry) => {
    if (armed !== entry.id) return setArmed(entry.id);
    setSending(true);
    try {
      const res = await fetch("/api/admin/newsletter", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ entryId: entry.id }),
      });
      const body = await res.json().catch(() => ({}));
      if (res.ok) toast.success(`Wysłano do ${body.sent} osób`);
      else toast.error(`${body.error ?? "Błąd wysyłki"}${body.sent ? ` (wysłano już ${body.sent})` : ""}`);
    } catch {
      toast.error("Błąd połączenia");
    } finally {
      setSending(false);
      setArmed(null);
    }
  };

  if (!data) return <AdminState state={state} retry={load} />;

  return (
    <div className="flex max-w-3xl flex-col gap-6 pb-12">
      <AdminHeader icon={Mail} title="Newsletter">
        Zapisanych (potwierdzonych): <strong className="tabular-nums text-[var(--text)]">{data.subscribers}</strong>
          {!data.mailReady && " - Resend nie jest skonfigurowany, wysyłka nie zadziała."}
      </AdminHeader>
      <ul className="glass flex flex-col divide-y divide-[var(--border-color)] overflow-hidden rounded-[var(--radius-card)]">
        {data.entries.map((e) => (
          <li key={e.id} className="flex flex-col items-start gap-3 p-4 sm:flex-row sm:items-center sm:gap-4">
            <div className="flex w-full min-w-0 flex-1 flex-col">
              <a href={`/pl/journal/${e.slug}`} className="font-semibold hover:underline sm:truncate">{e.title}</a>
              <span className="text-xs text-[var(--text-muted)]">{new Date(e.published_at).toLocaleDateString("pl-PL")}</span>
            </div>
            <Button
              type="button"
              size="sm"
              variant={armed === e.id ? "destructive" : "outline"}
              disabled={sending || !data.mailReady || data.subscribers === 0}
              onClick={() => send(e)}
              onBlur={() => armed === e.id && !sending && setArmed(null)}
            >
              <Send className="h-4 w-4" aria-hidden="true" />
              {armed === e.id ? `Na pewno? Wyślij do ${data.subscribers}` : "Wyślij newsletter"}
            </Button>
          </li>
        ))}
      </ul>
    </div>
  );
}
