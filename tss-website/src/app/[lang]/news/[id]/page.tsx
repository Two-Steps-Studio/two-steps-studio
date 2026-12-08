import { notFound, permanentRedirect } from "next/navigation";
import { DEFAULT_LOCALE, isLocale, withLocale } from "@/lib/i18n";
import { getJournalSlugById } from "@/lib/journal-data";

// Old /news/<id> links go to the entry's Journal address.
export default async function NewsEntryRedirect({ params }: { params: Promise<{ lang: string; id: string }> }) {
  const { lang, id } = await params;
  const slug = await getJournalSlugById(id);
  if (!slug) notFound();
  permanentRedirect(withLocale(`/journal/${slug}`, isLocale(lang) ? lang : DEFAULT_LOCALE));
}
