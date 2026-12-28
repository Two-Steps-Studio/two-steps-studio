import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { JournalCover, JournalRow, KindTag } from "@/components/journal/JournalCard";
import { ProjectCard } from "@/components/projects/ProjectCard";
import { DEFAULT_LOCALE, isLocale, withLocale, type Locale } from "@/lib/i18n";
import { excerpt, formatDate, localizeEntry } from "@/lib/journal";
import { cn } from "@/lib/utils";
import { getJournalEntry, listJournal } from "@/lib/journal-data";
import { getProjectById } from "@/lib/projects-data";
import { messages } from "@/locales";
import { SITE_OG_IMAGE } from "@/lib/page-metadata";
import { SITE_ORIGIN } from "@/lib/site-url";

type Props = { params: Promise<{ lang: string; slug: string }> };

const langOf = (lang: string): Locale => (isLocale(lang) ? lang : DEFAULT_LOCALE);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang: raw, slug } = await params;
  const lang = langOf(raw);
  const entry = await getJournalEntry(slug);
  if (!entry) return {};
  const text = localizeEntry(entry, lang);
  const description = excerpt(text.content) || undefined;
  const path = `/journal/${entry.slug}`;
  return {
    title: `${text.title} - Two Steps Studio`,
    description,
    alternates: {
      canonical: withLocale(path, lang),
      languages: { pl: withLocale(path, "pl"), en: withLocale(path, "en"), "x-default": withLocale(path, "en") },
    },
    openGraph: {
      title: text.title,
      description,
      type: "article",
      publishedTime: entry.published_at,
      images: [entry.image_url ? { url: entry.image_url } : SITE_OG_IMAGE],
    },
    twitter: { card: "summary_large_image", title: text.title, description },
  };
}

export default async function JournalEntryPage({ params }: Props) {
  const { lang: raw, slug } = await params;
  const lang = langOf(raw);
  const entry = await getJournalEntry(slug);
  if (!entry) notFound();
  // The entry itself must show even when the list of others can't be read.
  const [project, latest] = await Promise.all([
    entry.project_id ? getProjectById(entry.project_id) : null,
    listJournal({ limit: 4 }).catch(() => []),
  ]);
  const more = latest.filter((e) => e.slug !== entry.slug).slice(0, 3);
  const t = messages[lang].journal;
  const text = localizeEntry(entry, lang);

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": entry.kind === "news" ? "NewsArticle" : "BlogPosting",
    headline: text.title,
    url: `${SITE_ORIGIN}/${lang}/journal/${entry.slug}`,
    mainEntityOfPage: `${SITE_ORIGIN}/${lang}/journal/${entry.slug}`,
    inLanguage: lang,
    datePublished: entry.published_at,
    image: entry.image_url ?? undefined,
    author: entry.author ? { "@type": "Person", name: entry.author } : { "@type": "Organization", name: "Two Steps Studio" },
    publisher: { "@type": "Organization", name: "Two Steps Studio", url: SITE_ORIGIN, logo: `${SITE_ORIGIN}/icon-512.png` },
  };

  return (
    <article className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <script
        type="application/ld+json"
        // JSON.stringify output with "<" escaped, so text from the entry can
        // never close the script tag.
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
      />
      <Link
        href={withLocale("/journal", lang)}
        className="inline-flex w-fit items-center gap-2 text-sm font-semibold text-ocean-ink hover:underline"
      >
        <ArrowLeft size={16} aria-hidden="true" />
        {t.back}
      </Link>

      <header className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          <KindTag kind={entry.kind} lang={lang} />
          <time dateTime={entry.published_at}>{formatDate(entry.published_at, lang)}</time>
          {entry.author && (
            <span>
              · {t.by}: {entry.author}
            </span>
          )}
        </div>
        <h1 className="headline text-4xl md:text-6xl">{text.title}</h1>
        {text.fallback && <p className="text-xs text-muted-foreground">{messages[lang].projectPage.plOnly}</p>}
      </header>

      <div className={cn("overflow-hidden rounded-[1.75rem]", entry.image_url ? "aspect-[16/9]" : "aspect-[16/9] md:aspect-[21/9]")}>
        <JournalCover entry={entry} />
      </div>

      {text.content && (
        // Plain text: line breaks kept, nothing rendered as HTML.
        <div className="whitespace-pre-line text-lg leading-relaxed md:text-xl md:leading-relaxed">{text.content}</div>
      )}

      {project && (
        <aside className="flex flex-col gap-3 border-t border-[var(--border-color)] pt-6">
          <h2 className="text-lg">{t.project}</h2>
          <div className="max-w-sm">
            <ProjectCard project={project} lang={lang} />
          </div>
        </aside>
      )}

      {more.length > 0 && (
        <aside aria-labelledby="journal-more" className="mt-10 flex flex-col gap-4">
          <h2 id="journal-more" className="headline text-3xl">{t.more}</h2>
          <ul className="border-t-2 border-[var(--text)]">
            {more.map((e) => (
              <li key={e.id} className="border-b border-[var(--border-color)]">
                <JournalRow entry={e} lang={lang} />
              </li>
            ))}
          </ul>
        </aside>
      )}
    </article>
  );
}
