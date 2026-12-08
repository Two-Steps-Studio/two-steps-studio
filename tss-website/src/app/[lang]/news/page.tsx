import { permanentRedirect } from "next/navigation";
import { DEFAULT_LOCALE, isLocale, withLocale } from "@/lib/i18n";

// The news list became the Journal.
export default async function NewsRedirect({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  permanentRedirect(withLocale("/journal", isLocale(lang) ? lang : DEFAULT_LOCALE));
}
