import Link from "next/link";
import { withLocale, type Locale } from "@/lib/i18n";
import { excerpt, formatDate, localizeEntry, type JournalEntry } from "@/lib/journal";
import { messages } from "@/locales";
import { cn } from "@/lib/utils";

// Kinds read by their label; the colour only groups them visually.
const KIND_CLASS: Record<JournalEntry["kind"], string> = {
  news: "bg-ocean-bg text-ocean-ink",
  devlog: "bg-dev-bg text-dev-ink",
  announcement: "bg-games-bg text-games-ink",
};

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

/** One entry as a line in a list (Discover). */
export function JournalRow({ entry, lang }: { entry: JournalEntry; lang: Locale }) {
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
        <h3 className="text-xl leading-tight group-hover:text-ocean-ink md:text-2xl">{text.title}</h3>
        {text.content && <span className="line-clamp-2 text-muted-foreground">{excerpt(text.content)}</span>}
      </span>
    </Link>
  );
}
