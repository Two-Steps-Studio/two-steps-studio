"use client";

import { useState } from "react";
import { FormPrivacyNote } from "@/components/legal/FormPrivacyNote";
import Link from "@/components/locale-link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useLanguage } from "@/hooks/use-translation";
import { DISCORD_PATH } from "@/lib/links";
import { pickText } from "@/lib/localized-text";
import { AREAS, type Area, type RecruitmentRole } from "@/lib/recruitment";

const EMPTY = { name: "", email: "", discord: "", position: "", experience: "", motivation: "", portfolio: "", website: "" };
type Field = keyof typeof EMPTY;

const ERRORS: Record<number, "rateLimited" | "invalid" | "roleClosed"> = { 429: "rateLimited", 400: "invalid", 409: "roleClosed" };
// The look of ui/input.
const select = "h-10 w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg)] px-3 text-base md:text-sm";

export function RecruitmentForm({ roles, roleId, onRole }: { roles: RecruitmentRole[]; roleId: string | null; onRole: (id: string | null) => void }) {
  const { t, language } = useLanguage();
  const tr = t.rekrutacja;
  const [f, setF] = useState(EMPTY);
  const [area, setArea] = useState<Area>("games");
  const [state, setState] = useState<"idle" | "sending" | "sent">("idle");
  const [error, setError] = useState<string | null>(null);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    setState("sending");
    setError(null);
    const res = await fetch("/api/recruitment", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...f, role_id: roleId, area, locale: language }),
    }).catch(() => null);
    if (res?.ok) {
      setF((prev) => ({ ...EMPTY, name: prev.name, email: prev.email, discord: prev.discord }));
      return setState("sent");
    }
    setState("idle");
    setError(tr[(res && ERRORS[res.status]) || "submitError"]);
  };

  if (state === "sent") {
    return (
      <div role="status" className="glass flex flex-col items-start gap-4 rounded-[var(--radius-card)] p-6 md:p-8">
        <h2 id="apply" className="text-2xl">{tr.sentTitle}</h2>
        <p className="max-w-prose">{tr.sentText}</p>
        <div className="flex flex-wrap gap-3">
          <Button asChild className="h-11 px-5"><a href={DISCORD_PATH}>{tr.sentDiscord}</a></Button>
          <Button type="button" variant="ghost" className="h-11 px-5" onClick={() => setState("idle")}>{tr.sentAgain}</Button>
        </div>
      </div>
    );
  }

  const bind = (key: Field) => ({
    id: key,
    name: key,
    value: f[key],
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF((prev) => ({ ...prev, [key]: e.target.value })),
  });
  const input = (key: "name" | "email" | "discord" | "position" | "portfolio", props: React.ComponentProps<typeof Input> = {}) => (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={key}>{tr[key]}</Label>
      <Input {...bind(key)} maxLength={200} required {...props} />
    </div>
  );

  return (
    <form onSubmit={send} className="glass flex flex-col gap-5 rounded-[var(--radius-card)] p-5 md:p-8">
      <h2 id="apply" className="text-2xl">{tr.formTitle}</h2>
      {roles.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="role">{tr.role}</Label>
          <select id="role" value={roleId ?? ""} onChange={(e) => onRole(e.target.value || null)} className={select}>
            {roles.map((r) => (
              <option key={r.id} value={r.id}>{pickText(r.title_pl, r.title_en, language).value} ({[tr.areas[r.area], r.project].filter(Boolean).join(", ")})</option>
            ))}
            <option value="">{tr.openRole}</option>
          </select>
        </div>
      )}
      {!roleId && (
        <div className="grid gap-5 md:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="area">{tr.area}</Label>
            <select id="area" value={area} onChange={(e) => setArea(e.target.value as Area)} className={select}>
              {AREAS.map((a) => <option key={a} value={a}>{tr.areas[a]}</option>)}
            </select>
          </div>
          {input("position", { placeholder: tr.positionPlaceholder })}
        </div>
      )}
      <div className="grid gap-5 md:grid-cols-3">
        {input("name", { autoComplete: "nickname" })}
        {input("email", { type: "email", autoComplete: "email" })}
        {input("discord", { autoComplete: "off" })}
      </div>
      {(["experience", "motivation"] as const).map((key) => (
        <div key={key} className="flex flex-col gap-1.5">
          <Label htmlFor={key}>{tr[key]}</Label>
          <Textarea {...bind(key)} required maxLength={1000} rows={4} placeholder={key === "experience" ? tr.experiencePlaceholder : undefined} />
        </div>
      ))}
      {input("portfolio", { required: false, inputMode: "url", autoComplete: "url", placeholder: tr.portfolioPlaceholder })}
      {/* Honeypot for bots: hidden from people and screen readers. */}
      <input {...bind("website")} type="text" tabIndex={-1} autoComplete="off" aria-hidden="true" className="absolute -left-[9999px] h-px w-px opacity-0" />
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" className="h-11 px-6" disabled={state === "sending"}>{state === "sending" ? tr.submitting : tr.submit}</Button>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      </div>
      <FormPrivacyNote />
      <p className="text-sm text-muted-foreground">
        {tr.needHelp} <Link href="/contact" className="underline">{tr.contactLink}</Link>
      </p>
    </form>
  );
}
