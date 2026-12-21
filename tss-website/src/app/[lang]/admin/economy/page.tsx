"use client";

import { useCallback, useEffect, useState } from "react";
import { Coins } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { ECONOMY_FIELDS, type EconomyAdjustment, type EconomyField } from "@/lib/economy";

// Internal tool, Polish only like the rest of /admin. Every correction has a
// reason, shows up in the history below and can be undone once.

type Profile = { id: string; username: string | null } & Record<EconomyField, number | string | boolean | null>;
type Data = { profile: Profile | null; adjustments: EconomyAdjustment[]; canPln: boolean };
type Found = { id: string; username: string | null };
type Pending = { title: string; body: Record<string, unknown> };

const select = "h-9 rounded-md border border-[var(--border-color)] bg-[var(--card-bg)] px-2 text-sm";
const nf = (v: unknown, pln = false) => Number(v ?? 0).toLocaleString("pl-PL", pln ? { minimumFractionDigits: 2, maximumFractionDigits: 2 } : {});

function change(a: EconomyAdjustment): string {
  const meta = ECONOMY_FIELDS[a.field];
  if (meta.kind === "flag") return `${meta.label} ${a.after_value === "true" ? "włączony" : "wyłączony"}`;
  const sign = (a.delta ?? 0) > 0 ? "+" : "";
  return `${meta.label} ${sign}${nf(a.delta, meta.kind === "pln")}${meta.kind === "pln" ? " zł" : ""} (${nf(a.before_value, meta.kind === "pln")} → ${nf(a.after_value, meta.kind === "pln")})`;
}

export default function AdminEconomyPage() {
  const [user, setUser] = useState(() => (typeof window === "undefined" ? "" : new URLSearchParams(window.location.search).get("user") ?? ""));
  const [data, setData] = useState<Data | null>(null);
  const [state, setState] = useState<"loading" | "forbidden" | "ready">("loading");
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<Found[]>([]);
  const [form, setForm] = useState({ field: "money" as EconomyField, delta: "", flag: true, reason: "" });
  const [pending, setPending] = useState<Pending | null>(null);
  const [note, setNote] = useState<{ text: string; error: boolean } | null>(null);

  const load = useCallback((id: string) => {
    fetch(`/api/admin/economy${id ? `?user=${encodeURIComponent(id)}` : ""}`)
      .then(async (res) => {
        if (res.status === 401 || res.status === 403) return setState("forbidden");
        const body = await res.json().catch(() => ({}));
        if (!res.ok) setNote({ text: body.error || "Nie udało się wczytać.", error: true });
        setData(res.ok ? body : { profile: null, adjustments: [], canPln: false });
        setState("ready");
      })
      .catch(() => setNote({ text: "Nie udało się wczytać.", error: true }));
  }, []);
  useEffect(() => load(user), [load, user]);

  useEffect(() => {
    if (query.trim().length < 2) return;
    const t = setTimeout(() => {
      fetch(`/api/admin/users?limit=8&search=${encodeURIComponent(query.trim())}`)
        .then((res) => res.json())
        .then((d) => setFound(d.users || []))
        .catch(() => {});
    }, 300);
    return () => clearTimeout(t);
  }, [query]);

  if (state === "loading") return null;
  if (state === "forbidden") return <p className="mx-auto mt-20 max-w-md text-center">Ta strona jest dla administratorów.</p>;
  if (!data) return null;

  const pick = (id: string) => {
    setUser(id);
    setQuery("");
    setFound([]);
    setNote(null);
    window.history.replaceState(null, "", id ? `?user=${encodeURIComponent(id)}` : window.location.pathname);
  };
  const post = async (body: Record<string, unknown>) => {
    const res = await fetch("/api/admin/economy", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const out = await res.json().catch(() => null);
    setNote(res.ok ? { text: "revert" in body ? "Cofnięte." : "Zapisane.", error: false } : { text: out?.error || "Nie udało się.", error: true });
    if (res.ok && !("revert" in body)) setForm((f) => ({ ...f, delta: "", reason: "" }));
    load(user);
  };

  const p = data.profile;
  const meta = ECONOMY_FIELDS[form.field];
  const who = p?.username || p?.id || "";
  const askAdjust = (e: React.FormEvent) => {
    e.preventDefault();
    const amount = Number(form.delta.replace(",", "."));
    setPending({
      title: meta.kind === "flag"
        ? `${form.flag ? "Włączyć" : "Wyłączyć"} ${meta.label} dla ${who}?`
        : `${amount > 0 ? "Dodać" : "Odjąć"} ${nf(Math.abs(amount), meta.kind === "pln")}${meta.kind === "pln" ? " zł" : ""} (${meta.label}) ${amount > 0 ? "dla" : "od"} ${who}?`,
      body: { user_id: p?.id, field: form.field, reason: form.reason, ...(meta.kind === "flag" ? { flag: form.flag } : { delta: amount }) },
    });
  };

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6 p-4 md:p-8">
      <header>
        <h1 className="flex items-center gap-3 text-4xl"><Coins className="size-8" aria-hidden /> Ekonomia</h1>
        <p className="text-muted-foreground">Korekty monet, banku, salda PLN i VIP. Każda z powodem, w historii i do cofnięcia.</p>
      </header>

      <div className="relative">
        <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Szukaj użytkownika po nicku..." aria-label="Szukaj użytkownika" />
        {query.trim().length >= 2 && found.length > 0 && (
          <ul className="glass absolute z-10 mt-1 w-full rounded-[var(--radius-card)] p-1">
            {found.map((f) => (
              <li key={f.id}>
                <button type="button" onClick={() => pick(f.id)} className="w-full rounded px-3 py-2 text-left text-sm hover:bg-[var(--card-bg)]">
                  {f.username || f.id}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      {note && <p role={note.error ? "alert" : "status"} className={note.error ? "text-sm text-destructive" : "text-sm"}>{note.text}</p>}

      {p && (
        <section className="glass flex flex-col gap-4 rounded-[var(--radius-card)] p-6" aria-label="Korekta">
          <div className="flex flex-wrap items-baseline gap-x-3">
            <h2 className="text-xl">{who}</h2>
            <button type="button" onClick={() => pick("")} className="text-sm text-muted-foreground underline">cała historia</button>
          </div>
          <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
            <div><dt className="text-muted-foreground">Monety</dt><dd className="text-lg tabular-nums">{nf(p.money)}</dd></div>
            <div><dt className="text-muted-foreground">Bank</dt><dd className="text-lg tabular-nums">{nf(p.bank)}</dd></div>
            <div><dt className="text-muted-foreground">Saldo PLN</dt><dd className="text-lg tabular-nums">{nf(p.pln_balance, true)} zł</dd></div>
            <div><dt className="text-muted-foreground">VIP</dt><dd className="text-lg">{(["vip_status", "svip_status", "mvip_status"] as const).filter((k) => p[k]).map((k) => ECONOMY_FIELDS[k].label).join(", ") || "-"}</dd></div>
          </dl>
          <form onSubmit={askAdjust} className="flex flex-wrap items-end gap-2">
            <label className="flex flex-col gap-1 text-sm">Co
              <select className={select} value={form.field} onChange={(e) => setForm((f) => ({ ...f, field: e.target.value as EconomyField }))}>
                {(Object.keys(ECONOMY_FIELDS) as EconomyField[]).map((k) => (
                  <option key={k} value={k} disabled={k === "pln_balance" && !data.canPln}>{ECONOMY_FIELDS[k].label}{k === "pln_balance" && !data.canPln ? " (tylko Owner)" : ""}</option>
                ))}
              </select>
            </label>
            {meta.kind === "flag" ? (
              <label className="flex flex-col gap-1 text-sm">Ustaw
                <select className={select} value={String(form.flag)} onChange={(e) => setForm((f) => ({ ...f, flag: e.target.value === "true" }))}>
                  <option value="true">włącz</option>
                  <option value="false">wyłącz</option>
                </select>
              </label>
            ) : (
              <label className="flex flex-col gap-1 text-sm">Ile (minus odejmuje)
                <Input inputMode="decimal" value={form.delta} onChange={(e) => setForm((f) => ({ ...f, delta: e.target.value }))} required className="w-36" placeholder={meta.kind === "pln" ? "np. 12,50" : "np. -500"} />
              </label>
            )}
            <label className="flex min-w-48 flex-1 flex-col gap-1 text-sm">Powód
              <Input value={form.reason} onChange={(e) => setForm((f) => ({ ...f, reason: e.target.value }))} minLength={3} maxLength={300} required placeholder="np. zwrot za błąd w sklepie" />
            </label>
            <Button type="submit">Zapisz korektę</Button>
          </form>
        </section>
      )}

      <section aria-label="Historia" className="flex flex-col gap-2">
        <h2 className="text-xl">{p ? "Historia tej osoby" : "Ostatnie korekty"}</h2>
        {data.adjustments.length === 0 && <p className="text-sm text-muted-foreground">Brak korekt.</p>}
        <ul className="flex flex-col gap-2">
          {data.adjustments.map((a) => (
            <li key={a.id} className="glass flex flex-wrap items-center gap-x-3 gap-y-1 rounded-[var(--radius-card)] p-3 text-sm">
              <span className="font-semibold">{change(a)}</span>
              {!p && (
                <button type="button" onClick={() => pick(a.user_id)} className="underline">{a.username || a.user_id}</button>
              )}
              <span className="text-muted-foreground">„{a.reason}”</span>
              <span className="w-full text-xs text-muted-foreground sm:w-auto">
                {a.actor_name || a.actor_id}, {new Date(a.created_at).toLocaleString("pl-PL", { dateStyle: "short", timeStyle: "short" })}
              </span>
              {a.reverted ? <span className="ml-auto text-xs text-muted-foreground">cofnięte</span>
                : a.reverts ? <span className="ml-auto text-xs text-muted-foreground">cofnięcie #{a.reverts}</span>
                : (a.field !== "pln_balance" || data.canPln) && (
                  <Button size="sm" variant="ghost" className="ml-auto" onClick={() => setPending({ title: `Cofnąć: ${change(a)}?`, body: { revert: a.id } })}>Cofnij</Button>
                )}
            </li>
          ))}
        </ul>
      </section>

      <AlertDialog open={!!pending} onOpenChange={(open) => !open && setPending(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{pending?.title}</AlertDialogTitle>
            <AlertDialogDescription>Zmiana trafi do historii z Twoim nickiem i powodem.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Anuluj</AlertDialogCancel>
            <AlertDialogAction onClick={() => pending && post(pending.body)}>Tak</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
