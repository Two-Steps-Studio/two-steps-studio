"use client";

import { useState } from "react";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useTranslation } from "@/hooks/use-translation";
import { useRouter } from "@/lib/locale-navigation";
import { supabase } from "@/lib/supabase";

/**
 * Deletes an own post or comment (RLS decides who may). Checks that a row
 * really went, so a refused delete is not shown as done. `then` is where
 * to go afterwards; without it the page refreshes.
 */
export function DeleteButton({ table, id, then }: { table: "posts" | "post_comments"; id: string; then?: string }) {
  const { t } = useTranslation();
  const tc = t.community;
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const remove = async () => {
    if (!supabase) return;
    setBusy(true);
    setFailed(false);
    const { data, error } = await supabase.from(table).delete().eq("id", id).select("id");
    setBusy(false);
    if (error || !data?.length) {
      setFailed(true);
      return;
    }
    if (then) router.push(then);
    else router.refresh();
  };

  return confirming ? (
    <span className="flex flex-wrap items-center justify-end gap-1">
      {failed && <span role="alert" className="text-sm text-destructive">{tc.error}</span>}
      <Button variant="ghost" size="sm" onClick={() => { setConfirming(false); setFailed(false); }} disabled={busy}>
        {tc.cancelDelete}
      </Button>
      <Button variant="destructive" size="sm" onClick={remove} disabled={busy}>
        {tc.confirmDelete}
      </Button>
    </span>
  ) : (
    <Button variant="ghost" size="sm" className="text-muted-foreground" onClick={() => setConfirming(true)}>
      <Trash2 className="size-4" aria-hidden />
      {tc.delete}
    </Button>
  );
}
