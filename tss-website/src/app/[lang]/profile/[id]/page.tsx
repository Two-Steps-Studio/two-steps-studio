import { notFound, permanentRedirect } from "next/navigation";
import { DEFAULT_LOCALE, isLocale, withLocale } from "@/lib/i18n";
import { getHandleById } from "@/lib/profiles-data";

// Profiles live at /u/<handle> now; old /profile/<id> links follow.
export default async function OldProfileRedirect({ params }: { params: Promise<{ lang: string; id: string }> }) {
  const { lang, id } = await params;
  const handle = await getHandleById(id);
  if (!handle) notFound();
  permanentRedirect(withLocale(`/u/${handle}`, isLocale(lang) ? lang : DEFAULT_LOCALE));
}
