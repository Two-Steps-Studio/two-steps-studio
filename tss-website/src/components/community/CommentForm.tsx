"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useTranslation } from "@/hooks/use-translation";
import { useRouter } from "@/lib/locale-navigation";
import { COMMENT_MAX } from "@/lib/community";
import { supabase } from "@/lib/supabase";
import { writeErrorText } from "./errors";

export function CommentForm({ postId }: { postId: string }) {
  const { t } = useTranslation();
  const tc = t.community;
  const router = useRouter();
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || !body.trim()) return;
    setBusy(true);
    setError(null);
    const { error: err } = await supabase.from("post_comments").insert({ post_id: postId, body: body.trim() });
    setBusy(false);
    if (err) {
      setError(writeErrorText(err, tc));
      return;
    }
    setBody("");
    router.refresh();
  };

  return (
    <form onSubmit={send} className="flex flex-col gap-2">
      <Textarea
        value={body}
        onChange={(e) => setBody(e.target.value)}
        maxLength={COMMENT_MAX}
        rows={2}
        placeholder={tc.commentPlaceholder}
        aria-label={tc.commentPlaceholder}
      />
      <div className="flex items-center justify-end gap-3">
        {error && <p role="alert" className="mr-auto text-sm text-destructive">{error}</p>}
        <Button type="submit" size="sm" disabled={busy || !body.trim()}>{tc.comment}</Button>
      </div>
    </form>
  );
}
