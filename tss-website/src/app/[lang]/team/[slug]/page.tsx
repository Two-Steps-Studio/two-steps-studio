import { smallAvatarUrl } from "@/lib/discord-avatar";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, CalendarDays, ExternalLink, Headphones, ListChecks } from "lucide-react";
import { MeetingForm } from "@/components/team/MeetingForm";
import { MeetingCard } from "@/components/team/MeetingCard";
import { TeamTasks } from "@/components/team/TeamTasks";
import { Button } from "@/components/ui/button";
import { DEFAULT_LOCALE, isLocale, withLocale, type Locale } from "@/lib/i18n";
import { ISLAND_CLASSES } from "@/lib/navigation";
import { getTeamSpace } from "@/lib/teams-data";
import { canManageMeeting, splitMeetings } from "@/lib/teams";
import { messages } from "@/locales";
import { cn } from "@/lib/utils";

type Props = { params: Promise<{ lang: string; slug: string }> };
const langOf = (lang: string): Locale => (isLocale(lang) ? lang : DEFAULT_LOCALE);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const lang = langOf((await params).lang);
  return { title: `${messages[lang].team.title} - Two Steps Studio`, robots: { index: false } };
}

// Members only: RLS hides a team from everyone else, and getTeamSpace reads
// that as null, so an outsider gets the same 404 as a team that does not exist.
export default async function TeamPage({ params }: Props) {
  const { lang: rawLang, slug } = await params;
  const lang = langOf(rawLang);
  const t = messages[lang].team;
  const space = await getTeamSpace(slug);
  if (!space) notFound();
  const { team, role, staff, viewerId, members } = space;
  const { upcoming, past } = splitMeetings(space.meetings);
  const meeting = (m: (typeof upcoming)[number], isPast = false) => (
    <MeetingCard
      key={m.id}
      meeting={m}
      lang={lang}
      discordUrl={isPast ? null : team.discord_url}
      canCancel={!isPast && canManageMeeting(m, viewerId, staff ? "staff" : role)}
      author={members.find((p) => p.profile_id === m.created_by)?.username ?? null}
      calendarFor={isPast ? null : team.name}
    />
  );

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-8 pt-4 md:pt-8">
      <header className="flex flex-col gap-4">
        <Link href={withLocale("/team", lang)} className="flex w-fit items-center gap-1 text-sm font-semibold text-muted-foreground hover:underline">
          <ArrowLeft className="size-4" aria-hidden /> {t.back}
        </Link>
        <h1 className="flex items-center gap-3 text-4xl tracking-tight sm:text-5xl">
          <span aria-hidden className={cn("size-4 rounded-full", team.island ? ISLAND_CLASSES[team.island].dot : "bg-[var(--text)]")} />
          {team.name}
        </h1>
        {team.description && <p className="text-muted-foreground">{team.description}</p>}
        <div className="flex flex-wrap gap-2">
          {team.discord_url && (
            <Button asChild>
              <a href={team.discord_url} target="_blank" rel="noopener noreferrer">
                <Headphones className="size-4" aria-hidden /> {t.discord} <ExternalLink className="size-3" aria-hidden />
              </a>
            </Button>
          )}
          {team.guidon_url && (
            <Button asChild variant="outline">
              <a href={team.guidon_url} target="_blank" rel="noopener noreferrer">
                <ListChecks className="size-4" aria-hidden /> {t.guidon} <ExternalLink className="size-3" aria-hidden />
              </a>
            </Button>
          )}
          {!team.discord_url && !team.guidon_url && <p className="text-sm text-muted-foreground">{t.noLinks}</p>}
        </div>
      </header>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_16rem]">
        <div className="flex flex-col gap-8">
        <TeamTasks teamId={team.id} guidonUrl={team.guidon_url} canManage={staff || role === "lead"} lang={lang} />
        <section className="flex flex-col gap-4" aria-labelledby="meetings">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <h2 id="meetings" className="flex items-center gap-2 text-2xl">
              <CalendarDays className="size-6" aria-hidden /> {t.meetings}
            </h2>
            <p className="text-xs text-muted-foreground">{t.timeNote}</p>
          </div>
          <MeetingForm teamId={team.id} />
          <h3 className="text-lg font-semibold">{t.upcoming}</h3>
          {upcoming.length === 0 ? (
            <p className="glass rounded-[var(--radius-card)] p-6 text-center text-muted-foreground">{t.noMeetings}</p>
          ) : (
            <ul className="flex flex-col gap-3">{upcoming.map((m) => meeting(m))}</ul>
          )}
          {past.length > 0 && (
            <>
              <h3 className="text-lg font-semibold">{t.past}</h3>
              <ul className="flex flex-col gap-3">{past.slice(0, 10).map((m) => meeting(m, true))}</ul>
            </>
          )}
        </section>
        </div>

        <section className="flex flex-col gap-3" aria-labelledby="people">
          <h2 id="people" className="text-2xl">{t.people}</h2>
          <ul className="glass flex flex-col gap-3 rounded-[var(--radius-card)] p-4">
            {members.map((p) => {
              const name = p.username || p.handle || "?";
              const row = (
                <>
                  {p.avatar_url ? (
                    <img src={smallAvatarUrl(p.avatar_url)} alt="" loading="lazy" className="size-9 shrink-0 rounded-full object-cover" />
                  ) : (
                    <span aria-hidden className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[var(--border-color)] font-semibold">
                      {name.slice(0, 1).toUpperCase()}
                    </span>
                  )}
                  <span className="flex min-w-0 flex-col">
                    <span className="truncate font-semibold">{name}</span>
                    <span className="text-xs text-muted-foreground">{t.roles[p.role]}</span>
                  </span>
                </>
              );
              return (
                <li key={p.profile_id}>
                  {p.handle ? (
                    <Link href={withLocale(`/u/${p.handle}`, lang)} className="flex items-center gap-3 hover:underline">{row}</Link>
                  ) : (
                    <div className="flex items-center gap-3">{row}</div>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      </div>
    </div>
  );
}
