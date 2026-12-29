"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useTranslation } from "@/hooks/use-translation";
import { useRouter } from "@/lib/locale-navigation";
import {
  PROJECT_STATUSES,
  PROJECT_VISIBILITIES,
  isProjectSlug,
  projectPath,
  slugify,
  type Island,
  type ProjectStatus,
  type ProjectVisibility,
} from "@/lib/projects";
import { EMPTY_PROJECT_FORM, type ProjectFormValues } from "./project-form-values";
import { supabase } from "@/lib/supabase";
import { isGithubRepo } from "@/lib/github-devlog";

// Community projects only offer the three themed islands; Studio is the
// studio's own island (its projects are added by the team).
const FORM_ISLANDS: Island[] = ["games", "records", "films", "dev"];

const selectClass =
  "h-9 w-full rounded-md border border-[var(--border-color)] bg-[var(--card-bg)] px-2 text-sm";

/**
 * Create (no projectId) or edit a project. RLS and column grants decide what is allowed.
 * The admin panel passes `save` (its own route; resolves to an error text or null)
 * and `textOnly` for a page whose state and cover come from its game.
 */
export function ProjectForm({ projectId, initial, save, textOnly = false }: {
  projectId?: string;
  initial?: ProjectFormValues;
  save?: (row: object) => Promise<string | null>;
  textOnly?: boolean;
}) {
  const { t } = useTranslation();
  const tf = t.projectForm;
  const router = useRouter();
  const [v, setV] = useState<ProjectFormValues>(initial ?? EMPTY_PROJECT_FORM);
  // A new project follows its title until the address is edited by hand.
  const [slugTouched, setSlugTouched] = useState(!!projectId);
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const islands = v.island === "studio" ? [...FORM_ISLANDS, "studio" as const] : FORM_ISLANDS;

  const set = <K extends keyof ProjectFormValues>(key: K, value: ProjectFormValues[K]) => {
    setStatus(null);
    setV((prev) => ({
      ...prev,
      [key]: value,
      ...(key === "title_pl" && !slugTouched ? { slug: slugify(String(value)) } : {}),
    }));
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isProjectSlug(v.slug)) return setStatus({ ok: false, text: tf.slugInvalid });
    if (v.cover_url && !v.cover_url.startsWith("https://")) return setStatus({ ok: false, text: tf.coverInvalid });
    const githubRepo = v.github_repo?.trim();
    if (githubRepo && !isGithubRepo(githubRepo)) return setStatus({ ok: false, text: tf.githubRepoInvalid });
    const row = {
      ...v,
      title_pl: v.title_pl.trim(),
      ...Object.fromEntries(
        (["title_en", "summary_pl", "summary_en", "body_pl", "body_en", "cover_url"] as const).map((k) => [
          k,
          v[k].trim() || null,
        ])
      ),
      ...(v.github_repo !== undefined ? { github_repo: githubRepo || null } : {}),
    };
    setBusy(true);
    if (save) {
      const error = await save(row);
      setBusy(false);
      return setStatus(error ? { ok: false, text: error } : { ok: true, text: tf.saved });
    }
    if (!supabase) return setBusy(false);
    const { data, error } = projectId
      ? await supabase.from("projects").update(row).eq("id", projectId).select("id")
      : await supabase.from("projects").insert(row).select("id");
    setBusy(false);
    if (error || !data?.length) {
      const text =
        error?.code === "23505" ? tf.slugTaken
        : error?.code === "54000" ? tf.rateLimited
        : error?.code === "42501" ? tf.needDiscord
        : tf.error;
      return setStatus({ ok: false, text });
    }
    if (projectId) {
      setStatus({ ok: true, text: tf.saved });
      router.refresh();
    } else {
      router.push(projectPath({ island: v.island, slug: v.slug }));
    }
  };

  const field = (key: keyof ProjectFormValues, label: string, props: { max: number; area?: boolean; required?: boolean }) => (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={`pf-${key}`}>{label}</Label>
      {props.area ? (
        <Textarea id={`pf-${key}`} value={v[key]} maxLength={props.max} rows={6} onChange={(e) => set(key, e.target.value)} />
      ) : (
        <Input id={`pf-${key}`} value={v[key]} maxLength={props.max} required={props.required} onChange={(e) => set(key, e.target.value)} />
      )}
    </div>
  );

  return (
    <form onSubmit={submit} className="glass flex flex-col gap-5 rounded-[var(--radius-card)] p-5 md:p-8">
      <div className="grid gap-5 md:grid-cols-2">
        {field("title_pl", tf.titlePl, { max: 120, required: true })}
        {field("title_en", tf.titleEn, { max: 120 })}
      </div>
      {!textOnly && <div className="grid gap-5 md:grid-cols-3">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="pf-island">{tf.island}</Label>
          <select id="pf-island" className={selectClass} value={v.island} onChange={(e) => set("island", e.target.value as Island)}>
            {islands.map((i) => <option key={i} value={i}>{tf.islands[i]}</option>)}
          </select>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="pf-status">{tf.status}</Label>
          <select id="pf-status" className={selectClass} value={v.status} onChange={(e) => set("status", e.target.value as ProjectStatus)}>
            {PROJECT_STATUSES.map((s) => <option key={s} value={s}>{t.projectStatus[s]}</option>)}
          </select>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="pf-visibility">{tf.visibility}</Label>
          <select id="pf-visibility" className={selectClass} value={v.visibility} onChange={(e) => set("visibility", e.target.value as ProjectVisibility)}>
            {PROJECT_VISIBILITIES.map((s) => <option key={s} value={s}>{tf.visibilities[s]}</option>)}
          </select>
        </div>
      </div>}
      {!textOnly && <div className="flex flex-col gap-1.5">
        <Label htmlFor="pf-slug">{tf.slug}</Label>
        <Input
          id="pf-slug"
          value={v.slug}
          maxLength={80}
          required
          onChange={(e) => {
            setSlugTouched(true);
            set("slug", e.target.value.toLowerCase());
          }}
        />
        <p className="text-xs text-muted-foreground">
          {tf.slugHint.replace("{island}", v.island).replace("{slug}", v.slug || "...")}
        </p>
      </div>}
      <div className="grid gap-5 md:grid-cols-2">
        {field("summary_pl", tf.summaryPl, { max: 300 })}
        {field("summary_en", tf.summaryEn, { max: 300 })}
        {field("body_pl", tf.bodyPl, { max: 20000, area: true })}
        {field("body_en", tf.bodyEn, { max: 20000, area: true })}
      </div>
      {!textOnly && field("cover_url", tf.cover, { max: 500 })}
      {v.github_repo !== undefined && (
        <div className="flex flex-col gap-1.5">
          {field("github_repo", tf.githubRepo, { max: 141 })}
          <p className="text-xs text-muted-foreground">{tf.githubRepoHint}</p>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={busy || !v.title_pl.trim()}>
          {busy ? tf.saving : projectId ? tf.save : tf.create}
        </Button>
        {status && (
          <p role={status.ok ? "status" : "alert"} className={status.ok ? "text-sm" : "text-sm text-destructive"}>
            {status.text}
          </p>
        )}
      </div>
    </form>
  );
}
