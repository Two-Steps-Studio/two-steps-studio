"use client";

import { useState } from "react";
import { Flag } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { useTranslation } from "@/hooks/use-translation";
import { REPORT_REASONS, type ReportReason, type ReportTarget } from "@/lib/community";
import { supabase } from "@/lib/supabase";
import { cn } from "@/lib/utils";
import { writeErrorText } from "./errors";

/** Report a post, comment, project or profile into the moderation queue. */
export function ReportButton({ targetType, targetId }: { targetType: ReportTarget; targetId: string }) {
  const { t } = useTranslation();
  const tc = t.community;
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<ReportReason>("spam");
  const [note, setNote] = useState("");
  const [status, setStatus] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);

  const send = async () => {
    if (!supabase) return;
    setBusy(true);
    const { error } = await supabase.from("reports").insert({
      target_type: targetType,
      target_id: targetId,
      reason,
      note: note.trim() || null,
    });
    setBusy(false);
    if (!error || error.code === "23505") {
      setSent(true);
      setStatus(error ? tc.alreadyReported : tc.reported);
    } else {
      setStatus(writeErrorText(error, tc));
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="sm" className="text-muted-foreground">
          <Flag className="size-4" aria-hidden />
          {tc.report}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{tc.reportTitle}</DialogTitle>
          <DialogDescription>{tc.reportLead}</DialogDescription>
        </DialogHeader>
        {sent ? (
          <p role="status" className="text-sm">{status}</p>
        ) : (
          <div className="flex flex-col gap-3">
            <div role="radiogroup" aria-label={tc.reportTitle} className="flex flex-wrap gap-2">
              {REPORT_REASONS.map((r) => (
                <button
                  key={r}
                  type="button"
                  role="radio"
                  aria-checked={reason === r}
                  onClick={() => setReason(r)}
                  className={cn(
                    "rounded-full border px-3 py-1.5 text-sm",
                    reason === r
                      ? "border-transparent bg-[var(--text)] text-[var(--bg)]"
                      : "border-[var(--border-color)] hover:bg-[var(--surface-hover)]"
                  )}
                >
                  {tc.reasons[r]}
                </button>
              ))}
            </div>
            <Textarea
              value={note}
              maxLength={500}
              onChange={(e) => setNote(e.target.value)}
              placeholder={tc.reportNote}
              aria-label={tc.reportNote}
            />
            {status && <p role="alert" className="text-sm text-destructive">{status}</p>}
          </div>
        )}
        {!sent && (
          <DialogFooter>
            <Button onClick={send} disabled={busy}>{tc.reportSend}</Button>
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  );
}
