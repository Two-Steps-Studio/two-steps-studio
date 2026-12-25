"use client";

import { startTransition, useActionState, useState } from "react";
import { CalendarPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useTranslation } from "@/hooks/use-translation";
import { planMeeting } from "@/lib/teams-actions";
import { MEETING_AGENDA_MAX, MEETING_DURATIONS, MEETING_TITLE_MAX, MEETING_TITLE_MIN, type MeetingResult } from "@/lib/teams";
import { cn } from "@/lib/utils";

/** "Plan a meeting", closed behind one button until needed. */
export function MeetingForm({ teamId }: { teamId: string }) {
  const { t } = useTranslation();
  const tr = t.team;
  const [open, setOpen] = useState(false);
  // datetime-local has no zone: the browser turns it into an ISO time here,
  // so the server stores the moment the person meant.
  const [local, setLocal] = useState("");
  const [state, action, pending] = useActionState<{ result: MeetingResult | null }, FormData>(
    async (prev, formData) => {
      formData.set("starts_at", local ? new Date(local).toISOString() : "");
      const next = await planMeeting(teamId, prev, formData);
      if (next.result === "saved") {
        setOpen(false);
        setLocal("");
      }
      return next;
    },
    { result: null }
  );

  const message = state.result && (
    <p role={state.result === "saved" ? "status" : "alert"} className={cn("text-sm", state.result !== "saved" && "text-destructive")}>
      {tr.results[state.result]}
    </p>
  );

  if (!open) {
    return (
      <div className="flex flex-col items-start gap-2">
        <Button variant="outline" onClick={() => setOpen(true)}>
          <CalendarPlus className="size-4" aria-hidden /> {tr.form.open}
        </Button>
        {message}
      </div>
    );
  }

  const select = "h-9 w-full rounded-md border border-[var(--border-color)] bg-[var(--card-bg)] px-2 text-sm";
  return (
    <form
      // Not <form action>: React would clear the fields after a refused save too.
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        startTransition(() => action(data));
      }}
      className="glass flex flex-col gap-4 rounded-[var(--radius-card)] p-4"
    >
      <div className="flex flex-col gap-2">
        <Label htmlFor="meeting-title">{tr.form.title}</Label>
        <Input id="meeting-title" name="title" required minLength={MEETING_TITLE_MIN} maxLength={MEETING_TITLE_MAX} />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-2">
          <Label htmlFor="meeting-start">{tr.form.startsAt}</Label>
          <Input id="meeting-start" type="datetime-local" required value={local} onChange={(e) => setLocal(e.target.value)} />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="meeting-duration">{tr.form.duration}</Label>
          <select id="meeting-duration" name="duration_min" defaultValue="60" className={select}>
            {MEETING_DURATIONS.map((d) => (
              <option key={d} value={d}>{tr.minutes.replace("{n}", String(d))}</option>
            ))}
          </select>
        </div>
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="meeting-agenda">{tr.form.agenda}</Label>
        <Textarea id="meeting-agenda" name="agenda" rows={3} maxLength={MEETING_AGENDA_MAX} />
      </div>
      <div className="flex gap-2">
        <Button type="submit" disabled={pending}>{tr.form.submit}</Button>
        <Button type="button" variant="ghost" onClick={() => setOpen(false)}>{tr.form.close}</Button>
      </div>
      {message}
    </form>
  );
}
