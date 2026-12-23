"use client";

import { useState, useTransition } from "react";
import { CalendarPlus, Headphones } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useTranslation } from "@/hooks/use-translation";
import { cancelMeeting } from "@/lib/teams-actions";
import { formatMeetingTime, meetingIcs, type TeamMeeting } from "@/lib/teams";

/** Saves the meeting as an .ics file: the member's calendar then reminds them. */
function downloadIcs(meeting: TeamMeeting, team: string, url: string | null) {
  const href = URL.createObjectURL(new Blob([meetingIcs(meeting, team, url)], { type: "text/calendar" }));
  const a = Object.assign(document.createElement("a"), { href, download: `${team}-${meeting.starts_at.slice(0, 10)}.ics` });
  a.click();
  URL.revokeObjectURL(href);
}

/** One meeting: when, how long, the agenda, and join / add to calendar / cancel. */
export function MeetingCard({ meeting, lang, discordUrl, canCancel, author, calendarFor }: {
  meeting: TeamMeeting;
  lang: string;
  discordUrl: string | null;
  canCancel: boolean;
  author: string | null;
  /** The team's name for an upcoming meeting; null hides "add to calendar". */
  calendarFor: string | null;
}) {
  const { t } = useTranslation();
  const tr = t.team;
  const [pending, start] = useTransition();
  const [failed, setFailed] = useState(false);

  return (
    <li className="glass flex flex-col gap-2 rounded-[var(--radius-card)] p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h4 className="text-lg font-semibold">{meeting.title}</h4>
        <time dateTime={meeting.starts_at} className="text-sm font-semibold tabular-nums">
          {formatMeetingTime(meeting.starts_at, lang)} · {tr.minutes.replace("{n}", String(meeting.duration_min))}
        </time>
      </div>
      {meeting.agenda && <p className="whitespace-pre-line text-sm text-muted-foreground">{meeting.agenda}</p>}
      {author && <p className="text-xs text-muted-foreground">{author}</p>}
      {(discordUrl || canCancel || calendarFor) && (
        <div className="flex flex-wrap items-center gap-2">
          {discordUrl && (
            <Button asChild size="sm">
              <a href={discordUrl} target="_blank" rel="noopener noreferrer">
                <Headphones className="size-4" aria-hidden /> {tr.join}
              </a>
            </Button>
          )}
          {calendarFor && (
            <Button size="sm" variant="outline" onClick={() => downloadIcs(meeting, calendarFor, discordUrl)}>
              <CalendarPlus className="size-4" aria-hidden /> {tr.addToCalendar}
            </Button>
          )}
          {canCancel && (
            <Button
              size="sm"
              variant="ghost"
              disabled={pending}
              onClick={() => start(async () => setFailed(!(await cancelMeeting(meeting.id)).ok))}
            >
              {tr.cancel}
            </Button>
          )}
          {failed && <span role="alert" className="text-sm text-destructive">{tr.cancelFailed}</span>}
        </div>
      )}
    </li>
  );
}
