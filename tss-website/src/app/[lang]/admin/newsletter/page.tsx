"use client";

import { useEffect, useState } from "react";
import { Mail, Send } from "lucide-react";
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
  const [denied, setDenied] = useState(false);
  const [armed, setArmed] = useState<number | null>(null);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    fetch("/api/admin/newsletter")
      .then(async (res) => {
        if (res.status === 401 || res.status === 403) return setDenied(true);
        if (!res.ok) throw new Error(String(res.status));
        setData(await res.json());
      })
      .catch(() => toast.error("Nie udało się wczytać newslettera"));
  }, []);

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

  if (denied) return <p className="p-8 text-center text-[var(--text-muted)]">Ta strona jest tylko dla administratorów.</p>;
  if (!data) return null;

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6 p-8">
      <header className="flex flex-col gap-2">
        <h1 className="flex items-center gap-3 text-4xl">
          <Mail className="h-8 w-8" aria-hidden="true" /> Newsletter
        </h1>
        <p className="text-[var(--text-muted)]">
          Zapisanych (potwierdzonych): <strong className="tabular-nums text-[var(--text)]">{data.subscribers}</strong>
          {!data.mailReady && " - Resend nie jest skonfigurowany, wysyłka nie zadziała."}
        </p>
      </header>
      <ul className="glass flex flex-col divide-y divide-[var(--border-color)] overflow-hidden rounded-[var(--radius-card)]">
        {data.entries.map((e) => (
          <li key={e.id} className="flex items-center gap-4 p-4">
            <div className="flex min-w-0 flex-1 flex-col">
              <a href={`/pl/journal/${e.slug}`} className="truncate font-semibold hover:underline">{e.title}</a>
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
