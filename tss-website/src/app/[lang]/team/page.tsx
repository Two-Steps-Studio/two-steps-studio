import type { Metadata } from "next";
import { loginHref } from "@/lib/safe-next";
import Link from "next/link";
import { Briefcase } from "lucide-react";
import { getViewerId } from "@/lib/community-data";
import { DEFAULT_LOCALE, isLocale, withLocale, type Locale } from "@/lib/i18n";
import { ISLAND_CLASSES } from "@/lib/navigation";
import { listMyTeams } from "@/lib/teams-data";
import { formatMeetingTime, type TeamKind } from "@/lib/teams";
import { messages } from "@/locales";
import { cn } from "@/lib/utils";

type Props = { params: Promise<{ lang: string }> };
const langOf = (lang: string): Locale => (isLocale(lang) ? lang : DEFAULT_LOCALE);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const lang = langOf((await params).lang);
  return { title: `${messages[lang].team.title} - Two Steps Studio`, robots: { index: false } };
}

export default async function TeamsPage({ params }: Props) {
  const lang = langOf((await params).lang);
  const t = messages[lang].team;
  const [viewerId, teams] = await Promise.all([getViewerId(), listMyTeams()]);
  const groups = (["department", "company"] as TeamKind[])
    .map((kind) => ({ kind, teams: teams.filter((x) => x.kind === kind) }))
    .filter((g) => g.teams.length > 0);

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-8 pt-4 md:pt-8">
      <header className="flex flex-col gap-3">
        <h1 className="flex items-center gap-3 text-4xl tracking-tight sm:text-5xl">
          <Briefcase className="size-9" aria-hidden /> {t.title}
        </h1>
        <p className="text-muted-foreground">{t.lead}</p>
      </header>
      {!viewerId ? (
        <Link href={withLocale(loginHref("/team"), lang)} className="glass rounded-[var(--radius-card)] p-6 font-semibold hover:underline">
          {t.signIn}
        </Link>
      ) : groups.length === 0 ? (
        <p className="glass rounded-[var(--radius-card)] p-8 text-center text-muted-foreground">{t.none}</p>
      ) : (
        groups.map((g) => (
          <section key={g.kind} className="flex flex-col gap-3">
            <h2 className="text-2xl">{t.kinds[g.kind]}</h2>
            <ul className="grid gap-3 sm:grid-cols-2">
              {g.teams.map((team) => (
                <li key={team.id}>
                  <Link
                    href={withLocale(`/team/${team.slug}`, lang)}
                    className="glass flex items-center gap-3 rounded-[var(--radius-card)] p-4 transition-transform hover:-translate-y-0.5"
                  >
                    <span aria-hidden className={cn("size-3 shrink-0 rounded-full", team.island ? ISLAND_CLASSES[team.island].dot : "bg-[var(--text)]")} />
                    <span className="flex flex-col">
                      <span className="text-lg font-semibold">{team.name}</span>
                      <span className="text-sm text-muted-foreground">{t.roles[team.role]}</span>
                      {team.nextMeeting && (
                        <span className="text-sm">
                          {t.nextMeeting.replace("{when}", formatMeetingTime(team.nextMeeting.starts_at, lang)).replace("{title}", team.nextMeeting.title)}
                        </span>
                      )}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
    </div>
  );
}
