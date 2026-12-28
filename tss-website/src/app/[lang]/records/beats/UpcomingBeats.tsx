import { MiniSprite } from "@/components/doodles/Doodles";
import { SectionTitle } from "@/components/doodles/SectionTitle";
import { useLanguage } from "@/hooks/use-translation";
import type { Beat } from "@/lib/beats";
import { cn } from "@/lib/utils";

/** Beats announced before their recording is uploaded. */
export function UpcomingBeats({ beats, className }: { beats: Beat[]; className?: string }) {
  const { t } = useLanguage();
  const tb = t.recordsBeats;
  return (
    <section className={cn("flex flex-col gap-8", className)}>
      <div className="flex flex-col gap-2">
        <SectionTitle>{tb.upcomingTitle}</SectionTitle>
        <p className="max-w-xl text-pretty text-lg text-muted-foreground">{tb.upcomingLead}</p>
      </div>
      <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {beats.map((beat) => (
          <li key={beat.id} className="glass flex items-center gap-5 overflow-hidden rounded-[var(--radius-card)] p-5">
            <div className="size-24 shrink-0 overflow-hidden rounded-2xl bg-records-art">
              {beat.cover_image ? (
                <img src={beat.cover_image} alt="" className="size-full object-cover" />
              ) : (
                <MiniSprite look="records" className="size-full scale-90" />
              )}
            </div>
            <div className="flex min-w-0 flex-col gap-1.5">
              <h3 className="font-display break-words text-2xl font-normal leading-none">{beat.title}</h3>
              {beat.description && <p className="text-sm">{beat.description}</p>}
              <p className="text-sm tabular-nums text-muted-foreground">
                {[beat.bpm && `${beat.bpm} ${tb.bpmUnit}`, beat.key].filter(Boolean).join(", ")}
              </p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
