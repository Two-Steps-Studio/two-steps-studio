import { permanentRedirect } from "next/navigation";
import { DEFAULT_LOCALE, isLocale, withLocale } from "@/lib/i18n";

// Cosmetics live in the profile now (decision 10: no separate shop).
export default async function ShopRedirect({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  permanentRedirect(withLocale("/profile/cosmetics", isLocale(lang) ? lang : DEFAULT_LOCALE));
}
