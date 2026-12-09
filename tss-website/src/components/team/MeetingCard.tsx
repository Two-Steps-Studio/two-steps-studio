"use client";

import { useState, useTransition } from "react";
import { Headphones } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useTranslation } from "@/hooks/use-translation";
import { cancelMeeting } from "@/lib/teams-actions";
import { formatMeetingTime, type TeamMeeting } from "@/lib/teams";

/** One meeting: when, how long, the agenda, and join / cancel. */
export function MeetingCard({ meeting, lang, discordUrl, canCancel, author }: {
  meeting: TeamMeeting;
  lang: string;
  discordUrl: string | null;
  canCancel: boolean;
  author: string | null;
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
      {(discordUrl || canCancel) && (
        <div className="flex flex-wrap items-center gap-2">
          {discordUrl && (
            <Button asChild size="sm">
              <a href={discordUrl} target="_blank" rel="noopener noreferrer">
                <Headphones className="size-4" aria-hidden /> {tr.join}
              </a>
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
