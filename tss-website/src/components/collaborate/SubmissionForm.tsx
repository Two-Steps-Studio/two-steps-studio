"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useTranslation } from "@/hooks/use-translation";
import { SUBMISSION_KINDS, type SubmissionKind } from "@/lib/submissions";
import { cn } from "@/lib/utils";

type Fields = { name: string; email: string; discord: string; company: string; title: string; message: string; link: string };
const EMPTY: Fields = { name: "", email: "", discord: "", company: "", title: "", message: "", link: "" };

export function SubmissionForm({ initialKind = "collaboration" }: { initialKind?: SubmissionKind }) {
  const { t } = useTranslation();
  const tc = t.collaborate;
  const [kind, setKind] = useState<SubmissionKind>(initialKind);
  const [f, setF] = useState<Fields>(EMPTY);
  const [website, setWebsite] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent">("idle");
  const [error, setError] = useState<string | null>(null);

  const set = (key: keyof Fields) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setF((prev) => ({ ...prev, [key]: e.target.value }));

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    setState("sending");
    setError(null);
    const res = await fetch("/api/submissions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind, ...f, company: kind === "business" ? f.company : "", website }),
    }).catch(() => null);
    if (res?.ok) return setState("sent");
    setState("idle");
    setError(res?.status === 429 ? tc.rateLimited : res?.status === 400 ? tc.invalid : tc.error);
  };

  if (state === "sent") {
    return <p role="status" className="glass rounded-[var(--radius-card)] p-6 text-lg">{tc.sent}</p>;
  }

  const input = (key: keyof Fields, label: string, props: React.ComponentProps<typeof Input> = {}) => (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={`sub-${key}`}>{label}</Label>
      <Input id={`sub-${key}`} value={f[key]} onChange={set(key)} {...props} />
    </div>
  );

  return (
    <form onSubmit={send} className="glass flex flex-col gap-5 rounded-[var(--radius-card)] p-5 md:p-8">
      <h2 className="text-2xl">{tc.formTitle}</h2>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-medium">{tc.kindLabel}</legend>
        <div className="grid gap-3 md:grid-cols-3">
          {SUBMISSION_KINDS.map((k) => (
            <label
              key={k}
              className={cn(
                "flex cursor-pointer flex-col gap-1 rounded-xl border p-4 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ocean-ink",
                kind === k
                  ? "border-ocean-ink bg-ocean-bg"
                  : "border-[var(--border-color)] hover:bg-[var(--surface-hover)]"
              )}
            >
              <input type="radio" name="kind" value={k} checked={kind === k} onChange={() => setKind(k)} className="sr-only" />
              <span className="font-semibold">{tc.kinds[k].title}</span>
              <span className="text-sm text-muted-foreground">{tc.kinds[k].text}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="grid gap-5 md:grid-cols-2">
        {input("name", tc.name, { required: true, maxLength: 100, autoComplete: "name" })}
        {input("email", tc.email, { required: true, type: "email", maxLength: 254, autoComplete: "email" })}
        {input("discord", tc.discord, { maxLength: 100 })}
        {kind === "business" && input("company", tc.company, { maxLength: 150, autoComplete: "organization" })}
      </div>
      {input("title", tc.subject, { required: true, maxLength: 150 })}
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="sub-message">{tc.message}</Label>
        <Textarea id="sub-message" value={f.message} onChange={set("message")} required maxLength={5000} rows={6} />
      </div>
      {input("link", tc.link, { type: "url", maxLength: 500, placeholder: "https://" })}
      {/* Honeypot for bots: hidden from people and screen readers. */}
      <input
        type="text"
        name="website"
        value={website}
        onChange={(e) => setWebsite(e.target.value)}
        tabIndex={-1}
        autoComplete="off"
        aria-hidden="true"
        className="absolute -left-[9999px] h-px w-px opacity-0"
      />
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={state === "sending"}>{state === "sending" ? tc.sending : tc.send}</Button>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      </div>
      <p className="text-xs text-muted-foreground">{tc.privacy}</p>
    </form>
  );
}
