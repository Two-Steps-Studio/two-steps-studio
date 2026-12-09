import { DEFAULT_LOCALE, isLocale } from "@/lib/i18n";
import { journalFeedXml } from "@/lib/journal-feed";
import { listJournal } from "@/lib/journal-data";
import { messages } from "@/locales";

// RSS for feed readers and aggregators: /pl/journal/feed.xml, /en/journal/feed.xml.
export async function GET(_req: Request, { params }: { params: Promise<{ lang: string }> }) {
  const raw = (await params).lang;
  const lang = isLocale(raw) ? raw : DEFAULT_LOCALE;
  const t = messages[lang].journal;
  const xml = journalFeedXml(await listJournal({ limit: 30 }), lang, {
    title: `${t.title} - Two Steps Studio`,
    description: t.lead,
  });
  return new Response(xml, { headers: { "Content-Type": "application/rss+xml; charset=utf-8" } });
}
