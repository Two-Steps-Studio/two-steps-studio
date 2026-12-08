import { permanentRedirect } from "next/navigation";
import { DEFAULT_LOCALE, isLocale, withLocale } from "@/lib/i18n";

// The games catalog is the Games island now (decision 10: no separate
// shop; a game is played or bought on its own page).
export default async function GamesShopRedirect({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  permanentRedirect(withLocale("/games", isLocale(lang) ? lang : DEFAULT_LOCALE));
}
