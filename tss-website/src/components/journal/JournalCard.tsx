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

export function JournalCard({ entry, lang }: { entry: JournalEntry; lang: Locale }) {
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
        <h3 className="text-xl leading-tight group-hover:text-ocean-ink">{text.title}</h3>
        {text.content && <p className="line-clamp-3 text-sm text-muted-foreground">{excerpt(text.content)}</p>}
      </div>
    </Link>
  );
}
