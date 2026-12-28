"use client";

import { useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useTranslation } from "@/hooks/use-translation";
import { withLocale } from "@/lib/i18n";
import { REACTIONS, type ReactionKind } from "@/lib/community";
import { loginHref } from "@/lib/safe-next";
import { supabase } from "@/lib/supabase";
import { cn } from "@/lib/utils";

type Props = {
  postId: string;
  initialCounts: Record<ReactionKind, number>;
  initialMine: ReactionKind[];
  signedIn: boolean;
};

/** Toggles the visitor's reactions; counts update at once and roll back on failure. A guest goes to log in and comes back. */
export function ReactionBar({ postId, initialCounts, initialMine, signedIn }: Props) {
  const { t, language } = useTranslation();
  const router = useRouter();
  const pathname = usePathname();
  const [counts, setCounts] = useState(initialCounts);
  const [mine, setMine] = useState(new Set(initialMine));
  const [busy, setBusy] = useState(false);

  const toggle = async (kind: ReactionKind) => {
    if (!signedIn) return router.push(withLocale(loginHref(pathname), language));
    if (!supabase || busy) return;
    const had = mine.has(kind);
    const apply = (on: boolean) => {
      setMine((prev) => {
        const next = new Set(prev);
        if (on) next.add(kind);
        else next.delete(kind);
        return next;
      });
      setCounts((prev) => ({ ...prev, [kind]: prev[kind] + (on ? 1 : -1) }));
    };
    setBusy(true);
    apply(!had);
    const { error } = had
      ? await supabase.from("post_reactions").delete().eq("post_id", postId).eq("kind", kind)
      : await supabase.from("post_reactions").insert({ post_id: postId, kind });
    if (error) apply(had);
    setBusy(false);
  };

  return (
    <div className="flex flex-wrap gap-1.5">
      {REACTIONS.map(({ kind, emoji }) => {
        const active = mine.has(kind);
        return (
          <button
            key={kind}
            type="button"
            aria-pressed={active}
            aria-label={t.community.react.replace("{name}", kind).replace("{count}", String(counts[kind]))}
            onClick={() => toggle(kind)}
            className={cn(
              "flex min-h-9 items-center gap-1 rounded-full border px-3 text-sm transition-colors",
              active
                ? "border-ocean-ink/50 bg-ocean-bg text-ocean-ink"
                : "border-[var(--border-color)] bg-[var(--card-bg)] hover:bg-[var(--surface-hover)]"
            )}
          >
            <span aria-hidden>{emoji}</span>
            {counts[kind] > 0 && <span className="tabular-nums">{counts[kind]}</span>}
          </button>
        );
      })}
    </div>
  );
}
