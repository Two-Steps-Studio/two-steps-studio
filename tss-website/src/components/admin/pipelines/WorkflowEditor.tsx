"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { diffLines, reviewWorkflow, TEMPLATES, WORKFLOW_PATH, type PipelineRepo } from "@/lib/pipelines";
import { cn } from "@/lib/utils";

type Loaded = { text: string; sha?: string };

/** View, improve and change one workflow file. Saving opens a pull request. */
export function WorkflowEditor({ repo, path, canChange, onBack }: { repo: PipelineRepo; path: string | null; canChange: boolean; onBack: () => void }) {
  const [file, setFile] = useState<Loaded | null>(path ? null : { text: "" });
  const [text, setText] = useState(path ? "" : TEMPLATES[0].text);
  const [name, setName] = useState(path?.split("/").pop() ?? TEMPLATES[0].file);
  const [title, setTitle] = useState("");
  const [note, setNote] = useState<{ text: string; url?: string; error?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!path) return;
    let live = true;
    fetch(`/api/admin/pipelines?repo=${encodeURIComponent(repo.repo)}&path=${encodeURIComponent(path)}`)
      .then(async (res) => {
        const out = await res.json();
        if (!live) return;
        if (!res.ok) return setNote({ text: out.error || "Nie udało się wczytać pliku.", error: true });
        setFile(out);
        setText(out.text);
      })
      .catch(() => live && setNote({ text: "Nie udało się wczytać pliku.", error: true }));
    return () => { live = false; };
  }, [repo.repo, path]);

  const findings = useMemo(() => (file ? reviewWorkflow(text) : []), [file, text]);
  const changed = !!file && text !== file.text;
  const diff = useMemo(() => (file && changed && path ? diffLines(file.text, text) : []), [file, changed, path, text]);
  const target = path ?? `.github/workflows/${name}`;
  const taken = !path && repo.pipelines.some((p) => p.path === target);
  const blocked = findings.some((f) => f.level === "problem") || !WORKFLOW_PATH.test(target) || taken;

  const propose = async () => {
    setBusy(true);
    setNote(null);
    const res = await fetch("/api/admin/pipelines", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "propose", repo: repo.repo, path: target, text, sha: file?.sha, title: title || (path ? `Zmiana pipeline'u ${name}` : `Nowy pipeline ${name}`) }),
    }).catch(() => null);
    const out = await res?.json().catch(() => null);
    setBusy(false);
    setNote(res?.ok ? { text: "Gotowe, zmiana czeka jako pull request.", url: out.url } : { text: out?.error || "Nie udało się.", error: true });
  };

  return (
    <section className="glass flex flex-col gap-4 rounded-[var(--radius-card)] p-4 md:p-6" aria-label={path ? `Plik ${name}` : "Nowy pipeline"}>
      <div className="flex flex-wrap items-center gap-3">
        <Button size="sm" variant="ghost" onClick={onBack}><ArrowLeft aria-hidden /> Wróć</Button>
        <h2 className="min-w-0 flex-1 text-xl break-words">{path ? name : "Nowy pipeline"} <span className="text-sm text-muted-foreground">{repo.repo.split("/")[1]}</span></h2>
      </div>
      {note && (
        <p role={note.error ? "alert" : "status"} className={cn("text-sm", note.error && "text-destructive")}>
          {note.text} {note.url && <a href={note.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-semibold underline">Otwórz na GitHubie <ExternalLink className="size-3.5" aria-hidden /></a>}
        </p>
      )}
      {!path && (
        <div className="flex flex-wrap items-end gap-3">
          <div className="flex flex-col gap-1">
            <Label htmlFor="pipeline-file">Nazwa pliku</Label>
            <Input id="pipeline-file" value={name} onChange={(e) => setName(e.target.value)} className="w-48" />
          </div>
          <span className="flex flex-wrap items-center gap-2 text-sm">Wzór:
            {TEMPLATES.map((t) => <Button key={t.file} size="sm" variant="outline" onClick={() => { setText(t.text); setName(t.file); }}>{t.name}</Button>)}
          </span>
          {taken && <p className="text-sm text-destructive">Taki plik już jest w tym repo.</p>}
        </div>
      )}
      {file && (
        <>
          <div className="flex flex-col gap-2">
            <h3 className="font-semibold">Co poprawić</h3>
            {findings.length === 0 && <p className="text-sm text-muted-foreground">Nic. Plik jest poprawny i ma wszystko, co powinien.</p>}
            <ul className="flex flex-col gap-2 text-sm">
              {findings.map((f) => (
                <li key={f.key} className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className={cn("min-w-0 flex-1 basis-64", f.level === "problem" && "text-destructive")}>{f.text}</span>
                  {canChange && f.fixed && <Button size="sm" variant="outline" onClick={() => setText(f.fixed!)}>Popraw</Button>}
                </li>
              ))}
            </ul>
          </div>
          <Textarea
            aria-label="Treść pliku" value={text} readOnly={!canChange} spellCheck={false} wrap="off" onChange={(e) => setText(e.target.value)}
            className="field-sizing-fixed h-[28rem] overflow-auto font-mono text-base md:text-xs"
          />
          {diff.length > 0 && (
            <div className="flex flex-col gap-2">
              <h3 className="font-semibold">Co się zmieni</h3>
              <pre className="max-h-80 overflow-auto rounded-md border border-[var(--border-color)] p-3 font-mono text-xs">
                {diff.map((line, i) => (
                  <span key={i} className={cn("block", line.kind === "add" && "text-status-released", line.kind === "del" && "text-destructive", line.kind === "same" && "text-muted-foreground",
                    i > 0 && line.line - diff[i - 1].line > 1 && "mt-2 border-t border-[var(--border-color)] pt-2")}>
                    {{ add: "+ ", del: "- ", same: "  " }[line.kind]}{line.text}
                  </span>
                ))}
              </pre>
            </div>
          )}
          {canChange && changed && !note?.url && (
            <div className="flex flex-wrap items-end gap-3">
              <div className="flex min-w-0 flex-1 basis-64 flex-col gap-1">
                <Label htmlFor="pipeline-title">Opis zmiany</Label>
                <Input id="pipeline-title" value={title} maxLength={120} placeholder={path ? `Zmiana pipeline'u ${name}` : `Nowy pipeline ${name}`} onChange={(e) => setTitle(e.target.value)} />
              </div>
              <Button disabled={busy || blocked} onClick={propose}>{busy ? "Wysyłam..." : "Zrób pull request"}</Button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
