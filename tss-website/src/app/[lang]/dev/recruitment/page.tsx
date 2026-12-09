import { redirect } from "next/navigation";
import { DEFAULT_LOCALE, isLocale, withLocale } from "@/lib/i18n";

// One recruitment form (kenic, 2026-12-09): /recruitment, where "Dev" is
// the default type. Old links to the dev-only form land there.
export default async function DevRecruitmentRedirect({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  redirect(withLocale("/recruitment", isLocale(lang) ? lang : DEFAULT_LOCALE));
}
