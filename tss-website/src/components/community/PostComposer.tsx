"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useTranslation } from "@/hooks/use-translation";
import { useRouter } from "@/lib/locale-navigation";
import { POST_MAX } from "@/lib/community";
import { supabase } from "@/lib/supabase";
import { writeErrorText } from "./errors";

type ProjectOption = { id: string; title: string };

/** New post; `projects` are the ones the author is a member of. */
export function PostComposer({ projects, defaultProjectId }: { projects: ProjectOption[]; defaultProjectId?: string }) {
  const { t } = useTranslation();
  const tc = t.community;
  const router = useRouter();
  const [body, setBody] = useState("");
  const [projectId, setProjectId] = useState(defaultProjectId ?? "");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const publish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || !body.trim()) return;
    setBusy(true);
    setError(null);
    const { error: err } = await supabase
      .from("posts")
      .insert({ body: body.trim(), project_id: projectId || null });
    setBusy(false);
    if (err) {
      setError(writeErrorText(err, tc));
      return;
    }
    setBody("");
    router.refresh();
  };

  return (
    <form onSubmit={publish} className="glass flex flex-col gap-3 rounded-[var(--radius-card)] p-4">
      <Textarea
        value={body}
        onChange={(e) => setBody(e.target.value)}
        maxLength={POST_MAX}
        rows={3}
        placeholder={tc.composerPlaceholder}
        aria-label={tc.composerPlaceholder}
        className="min-h-24 resize-y"
      />
      <div className="flex flex-wrap items-center justify-between gap-3">
        {projects.length > 0 ? (
          <select
            value={projectId}
            onChange={(e) => setProjectId(e.target.value)}
            aria-label={tc.composerProject}
            className="h-9 max-w-full rounded-md border border-[var(--border-color)] bg-[var(--card-bg)] px-2 text-sm"
          >
            <option value="">{tc.composerNoProject}</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>{p.title}</option>
            ))}
          </select>
        ) : (
          <span />
        )}
        <Button type="submit" disabled={busy || !body.trim()}>
          {busy ? tc.publishing : tc.publish}
        </Button>
      </div>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    </form>
  );
}
