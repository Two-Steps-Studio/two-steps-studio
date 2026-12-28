import { PageHeader } from "@/components/PageHeader";
import type { Metadata } from "next";
import Link from "next/link";
import { JournalLead, JournalRow } from "@/components/journal/JournalCard";
import { IslandEmpty } from "@/components/projects/IslandEmpty";
import { DEFAULT_LOCALE, isLocale, withLocale, type Locale } from "@/lib/i18n";
import { JOURNAL_KINDS, isJournalKind } from "@/lib/journal";
import { listJournal } from "@/lib/journal-data";
import { messages } from "@/locales";
import { pillClass } from "@/lib/pill";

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
      languages: { pl: "/pl/journal", en: "/en/journal", "x-default": "/en/journal" },
      types: { "application/rss+xml": `/${lang}/journal/feed.xml` },
    },
  };
}

export default async function JournalPage({ params, searchParams }: Props) {
  const lang = langOf((await params).lang);
  const { kind: rawKind } = await searchParams;
  const kind = isJournalKind(rawKind) ? rawKind : undefined;
  const t = messages[lang].journal;
  const [latest, ...older] = await listJournal({ kind });

  const filters = [
    { label: t.all, href: "/journal", active: !kind },
    ...JOURNAL_KINDS.map((k) => ({ label: t.kinds[k], href: `/journal?kind=${k}`, active: kind === k })),
  ];

  return (
    <div className="flex flex-col gap-8">
      <PageHeader title={t.title} scene="journal" />

      {/* Nothing to filter in an empty Journal. */}
      {(latest || kind) && <nav aria-label={t.filterLabel} className="flex flex-wrap gap-2">
        {filters.map((f) => (
          <Link
            key={f.href}
            href={withLocale(f.href, lang)}
            aria-current={f.active ? "page" : undefined}
            className={pillClass(f.active)}
          >
            {f.label}
          </Link>
        ))}
      </nav>}

      {latest ? (
        <div className="flex flex-col gap-4">
          <JournalLead entry={latest} lang={lang} />
          {older.length > 0 && (
            <ul>
              {older.map((e) => (
                <li key={e.id} className="border-b border-[var(--border-color)]">
                  <JournalRow entry={e} lang={lang} headingAs="h2" />
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : (
        <IslandEmpty island="studio" art="empty-nothing-here" title={t.empty}>
          <Link href={withLocale("/community", lang)} className="font-semibold text-ocean-ink underline underline-offset-4">
            {messages[lang].nav.community}
          </Link>
        </IslandEmpty>
      )}
    </div>
  );
}
