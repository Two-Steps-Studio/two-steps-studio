import Link from "next/link";
import { withLocale, type Locale } from "@/lib/i18n";
import { excerpt, formatDate, localizeEntry, type JournalEntry } from "@/lib/journal";
import type { Island } from "@/lib/projects";
import { ProjectCover } from "@/components/projects/ProjectCover";
import { messages } from "@/locales";
import { cn } from "@/lib/utils";

// Kinds read by their label; the colour only groups them visually.
const KIND_CLASS: Record<JournalEntry["kind"], string> = {
  news: "bg-ocean-bg text-ocean-ink",
  devlog: "bg-dev-bg text-dev-ink",
  announcement: "bg-games-bg text-games-ink",
};

// Whose colour and sprite stand in when an entry has no image.
const KIND_ISLAND: Record<JournalEntry["kind"], Island> = { news: "studio", devlog: "dev", announcement: "games" };

export function KindTag({ kind, lang }: { kind: JournalEntry["kind"]; lang: Locale }) {
  return (
    <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-semibold", KIND_CLASS[kind])}>
      {messages[lang].journal.kinds[kind]}
    </span>
  );
}

// headingAs: h2 when the cards sit directly under the page h1 (the Journal
// list), h3 inside a titled section (default).
export function JournalCard({
  entry,
  lang,
  headingAs: Heading = "h3",
}: {
  entry: JournalEntry;
  lang: Locale;
  headingAs?: "h2" | "h3";
}) {
  const text = localizeEntry(entry, lang);
  return (
    <Link
      href={withLocale(`/journal/${entry.slug}`, lang)}
      className="group glass flex flex-col overflow-hidden rounded-[var(--radius-card)] transition-colors hover:border-ocean-ink/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ocean-ink"
    >
      {entry.image_url && (
        // Images come from any https host, so a plain img (see ProjectCard).
        <img src={entry.image_url} alt="" loading="lazy" className="aspect-[16/9] w-full object-cover" />
      )}
      <div className="flex flex-1 flex-col gap-2 p-5">
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <KindTag kind={entry.kind} lang={lang} />
          <time dateTime={entry.published_at}>{formatDate(entry.published_at, lang)}</time>
        </div>
        <Heading className="text-xl leading-tight group-hover:text-ocean-ink">{text.title}</Heading>
        {text.content && <p className="line-clamp-3 text-sm text-muted-foreground">{excerpt(text.content)}</p>}
      </div>
    </Link>
  );
}

/** An entry's picture: its own image, or a scene in the colour of its kind. */
export function JournalCover({ entry, className }: { entry: JournalEntry; className?: string }) {
  return <ProjectCover project={{ slug: entry.slug, island: KIND_ISLAND[entry.kind], cover_url: entry.image_url }} className={className} />;
}

/** The newest entry, at the top of the Journal. */
export function JournalLead({ entry, lang }: { entry: JournalEntry; lang: Locale }) {
  const text = localizeEntry(entry, lang);
  return (
    <Link
      href={withLocale(`/journal/${entry.slug}`, lang)}
      className="group glass grid overflow-hidden rounded-[1.75rem] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ocean-ink lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]"
    >
      <div className="aspect-[16/9] overflow-hidden lg:aspect-auto lg:min-h-[22rem]">
        <JournalCover entry={entry} className="transition-transform duration-500 ease-out group-hover:scale-[1.03]" />
      </div>
      <div className="flex flex-col justify-center gap-4 p-6 md:p-10">
        <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
          <KindTag kind={entry.kind} lang={lang} />
          <time dateTime={entry.published_at}>{formatDate(entry.published_at, lang)}</time>
        </div>
        <h2 className="headline text-3xl group-hover:text-ocean-ink md:text-5xl">{text.title}</h2>
        {text.content && <p className="line-clamp-4 text-muted-foreground md:text-lg">{excerpt(text.content)}</p>}
      </div>
    </Link>
  );
}

/** One entry as a line in a list. headingAs: as in JournalCard. */
export function JournalRow({ entry, lang, headingAs: Heading = "h3" }: { entry: JournalEntry; lang: Locale; headingAs?: "h2" | "h3" }) {
  const text = localizeEntry(entry, lang);
  return (
    <Link
      href={withLocale(`/journal/${entry.slug}`, lang)}
      className="group grid gap-x-6 gap-y-2 py-5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ocean-ink sm:grid-cols-[9rem_minmax(0,1fr)]"
    >
      <span className="flex items-center gap-3 text-sm text-muted-foreground sm:flex-col sm:items-start sm:gap-2">
        <time dateTime={entry.published_at}>{formatDate(entry.published_at, lang)}</time>
        <KindTag kind={entry.kind} lang={lang} />
      </span>
      <span className="flex flex-col gap-1.5">
        <Heading className="text-xl leading-tight group-hover:text-ocean-ink md:text-2xl">{text.title}</Heading>
        {text.content && <span className="line-clamp-2 text-muted-foreground">{excerpt(text.content)}</span>}
      </span>
    </Link>
  );
}
