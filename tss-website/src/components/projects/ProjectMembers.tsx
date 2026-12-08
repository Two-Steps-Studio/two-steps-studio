"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useTranslation } from "@/hooks/use-translation";
import { useRouter } from "@/lib/locale-navigation";
import { supabase } from "@/lib/supabase";

export type MemberRow = {
  profile_id: string;
  role: "owner" | "editor";
  status: "invited" | "active";
  handle: string | null;
  username: string | null;
};

type Props = { projectId: string; members: MemberRow[]; viewerId: string; viewerRole: "owner" | "editor" };

/** Authors of a project: owners invite and remove, anyone can leave. */
export function ProjectMembers({ projectId, members, viewerId, viewerRole }: Props) {
  const { t } = useTranslation();
  const tf = t.projectForm;
  const router = useRouter();
  const [handle, setHandle] = useState("");
  const [role, setRole] = useState<"owner" | "editor">("editor");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const isOwner = viewerRole === "owner";

  const invite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    setError(null);
    setBusy(true);
    const { data: profile } = await supabase
      .from("public_profiles")
      .select("id")
      .eq("handle", handle.trim().replace(/^@/, "").toLowerCase())
      .maybeSingle();
    if (!profile) {
      setBusy(false);
      return setError(tf.noProfile);
    }
    const { error: err } = await supabase
      .from("project_members")
      .insert({ project_id: projectId, profile_id: profile.id, role });
    setBusy(false);
    if (err) return setError(err.code === "23505" ? tf.alreadyMember : tf.error);
    setHandle("");
    router.refresh();
  };

  const remove = async (profileId: string) => {
    if (!supabase) return;
    setError(null);
    const { data, error: err } = await supabase
      .from("project_members")
      .delete()
      .eq("project_id", projectId)
      .eq("profile_id", profileId)
      .select("profile_id");
    if (err || !data?.length) return setError(err?.code === "23514" ? tf.lastOwner : tf.error);
    if (profileId === viewerId) router.push("/community");
    else router.refresh();
  };

  return (
    <section aria-labelledby="pf-members" className="glass flex flex-col gap-4 rounded-[var(--radius-card)] p-5 md:p-8">
      <div>
        <h2 id="pf-members" className="text-2xl">{tf.members}</h2>
        <p className="text-sm text-muted-foreground">{tf.membersLead}</p>
      </div>
      <ul className="flex flex-col divide-y divide-[var(--border-color)]">
        {members.map((m) => (
          <li key={m.profile_id} className="flex flex-wrap items-center justify-between gap-2 py-2">
            <span>
              <span className="font-semibold">{m.username ?? m.handle ?? m.profile_id}</span>
              <span className="ml-2 text-sm text-muted-foreground">
                {t.projectPage[m.role]}
                {m.status === "invited" && `, ${tf.invited}`}
              </span>
            </span>
            {(isOwner || m.profile_id === viewerId) && (
              <Button variant="ghost" size="sm" onClick={() => remove(m.profile_id)}>
                {m.profile_id === viewerId ? tf.leave : tf.remove}
              </Button>
            )}
          </li>
        ))}
      </ul>
      {isOwner && (
        <form onSubmit={invite} className="flex flex-wrap items-end gap-2">
          <Input
            value={handle}
            onChange={(e) => setHandle(e.target.value)}
            placeholder={tf.inviteHandle}
            aria-label={tf.inviteHandle}
            className="min-w-48 flex-1"
          />
          <select
            value={role}
            onChange={(e) => setRole(e.target.value as "owner" | "editor")}
            aria-label={tf.inviteRole}
            className="h-9 rounded-md border border-[var(--border-color)] bg-[var(--card-bg)] px-2 text-sm"
          >
            <option value="editor">{t.projectPage.editor}</option>
            <option value="owner">{t.projectPage.owner}</option>
          </select>
          <Button type="submit" disabled={busy || !handle.trim()}>{tf.invite}</Button>
        </form>
      )}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    </section>
  );
}

/** Owner-only: delete the whole project. */
export function DeleteProject({ projectId }: { projectId: string }) {
  const { t } = useTranslation();
  const tf = t.projectForm;
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState(false);

  const remove = async () => {
    if (!supabase) return;
    const { data, error: err } = await supabase.from("projects").delete().eq("id", projectId).select("id");
    if (err || !data?.length) return setError(true);
    router.push("/community");
  };

  return (
    <section aria-labelledby="pf-danger" className="glass flex flex-col gap-3 rounded-[var(--radius-card)] p-5 md:p-8">
      <h2 id="pf-danger" className="text-2xl">{tf.danger}</h2>
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="destructive" onClick={() => (confirming ? remove() : setConfirming(true))}>
          {confirming ? tf.confirmDelete : tf.deleteProject}
        </Button>
        {error && <p role="alert" className="text-sm text-destructive">{tf.error}</p>}
      </div>
    </section>
  );
}
