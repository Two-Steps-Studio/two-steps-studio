import type { Metadata } from "next";
import { SectionTitle } from "@/components/doodles/SectionTitle";
import { artSrc } from "@/lib/art";
import Link from "next/link";
import { JournalCard } from "@/components/journal/JournalCard";
import { DEFAULT_LOCALE, isLocale, withLocale, type Locale } from "@/lib/i18n";
import { JOURNAL_KINDS, isJournalKind } from "@/lib/journal";
import { listJournal } from "@/lib/journal-data";
import { messages } from "@/locales";
import { cn } from "@/lib/utils";

type Props = {
  params: Promise<{ lang: string }>;
  searchParams: Promise<{ kind?: string }>;
};

const langOf = (lang: string): Locale => (isLocale(lang) ? lang : DEFAULT_LOCALE);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const lang = langOf((await params).lang);
  const t = messages[lang].journal;
  return {
    title: `${t.title} - Two Steps Studio`,
    description: t.lead,
    alternates: {
      canonical: withLocale("/journal", lang),
      languages: { pl: "/pl/journal", en: "/en/journal", "x-default": "/pl/journal" },
      types: { "application/rss+xml": `/${lang}/journal/feed.xml` },
    },
  };
}

export default async function JournalPage({ params, searchParams }: Props) {
  const lang = langOf((await params).lang);
  const { kind: rawKind } = await searchParams;
  const kind = isJournalKind(rawKind) ? rawKind : undefined;
  const t = messages[lang].journal;
  const entries = await listJournal({ kind });

  const filters = [
    { label: t.all, href: "/journal", active: !kind },
    ...JOURNAL_KINDS.map((k) => ({ label: t.kinds[k], href: `/journal?kind=${k}`, active: kind === k })),
  ];

  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-col gap-3 pt-4 md:pt-8">
        <SectionTitle as="h1" sprite="studio" subtitle={t.lead}>
          {t.title}
        </SectionTitle>
      </header>

      <nav aria-label={t.filterLabel} className="flex flex-wrap gap-2">
        {filters.map((f) => (
          <Link
            key={f.href}
            href={withLocale(f.href, lang)}
            aria-current={f.active ? "page" : undefined}
            className={cn(
              "rounded-full border px-4 py-2 text-sm font-semibold transition-colors",
              f.active
                ? "border-transparent bg-ocean-ink text-white dark:text-[var(--bg)]"
                : "border-[var(--border-color)] bg-[var(--card-bg)] hover:bg-[var(--surface-hover)]"
            )}
          >
            {f.label}
          </Link>
        ))}
      </nav>

      {entries.length > 0 ? (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {entries.map((e) => (
            <JournalCard key={e.id} entry={e} lang={lang} headingAs="h2" />
          ))}
        </div>
      ) : (
        <div className="flex flex-col items-center gap-3 rounded-[var(--radius-card)] border-2 border-dashed border-ocean-art bg-ocean-bg px-6 py-10 text-center">
          <img src={artSrc("empty-nothing-here")} alt="" aria-hidden="true" className="h-40 w-auto" />
          <p className="text-lg font-semibold">{t.empty}</p>
        </div>
      )}
    </div>
  );
}
