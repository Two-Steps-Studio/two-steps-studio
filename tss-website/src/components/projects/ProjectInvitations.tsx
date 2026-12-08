"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { useTranslation } from "@/hooks/use-translation";
import { useRouter } from "@/lib/locale-navigation";
import { supabase } from "@/lib/supabase";

type Invitation = { project_id: string; role: "owner" | "editor"; projects: { title_pl: string } | null };

/** Open invitations for the signed-in person; nothing is shown when there are none. */
export function ProjectInvitations({ profileId }: { profileId: string }) {
  const { t } = useTranslation();
  const tf = t.projectForm;
  const router = useRouter();
  const [items, setItems] = useState<Invitation[]>([]);

  useEffect(() => {
    if (!supabase) return;
    let cancelled = false;
    supabase
      .from("project_members")
      .select("project_id, role, projects(title_pl)")
      .eq("profile_id", profileId)
      .eq("status", "invited")
      .then(({ data }) => {
        if (!cancelled && data) setItems(data as unknown as Invitation[]);
      });
    return () => {
      cancelled = true;
    };
  }, [profileId]);

  const answer = async (projectId: string, accept: boolean) => {
    if (!supabase) return;
    const { error } = accept
      ? await supabase.rpc("accept_project_invite", { p_project: projectId })
      : await supabase.from("project_members").delete().eq("project_id", projectId).eq("profile_id", profileId);
    if (error) return;
    setItems((prev) => prev.filter((i) => i.project_id !== projectId));
    router.refresh();
  };

  if (items.length === 0) return null;
  return (
    <section aria-labelledby="invitations" className="glass flex flex-col gap-3 rounded-[var(--radius-card)] p-5">
      <h2 id="invitations" className="text-xl">{tf.invitations}</h2>
      <ul className="flex flex-col gap-2">
        {items.map((i) => (
          <li key={i.project_id} className="flex flex-wrap items-center justify-between gap-2">
            <span>
              <span className="font-semibold">{i.projects?.title_pl ?? "?"}</span>
              <span className="ml-2 text-sm text-muted-foreground">{t.projectPage[i.role]}</span>
            </span>
            <span className="flex gap-2">
              <Button size="sm" onClick={() => answer(i.project_id, true)}>{tf.accept}</Button>
              <Button size="sm" variant="ghost" onClick={() => answer(i.project_id, false)}>{tf.decline}</Button>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
