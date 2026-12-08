import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PublicProfileView } from "@/components/profile/PublicProfileView";
import { DEFAULT_LOCALE, isLocale, withLocale, type Locale } from "@/lib/i18n";
import { getNickColor, getProfileByHandle, listAchievements, listProfileProjects } from "@/lib/profiles-data";

type Props = { params: Promise<{ lang: string; handle: string }> };

const langOf = (lang: string): Locale => (isLocale(lang) ? lang : DEFAULT_LOCALE);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang: raw, handle } = await params;
  const lang = langOf(raw);
  const profile = await getProfileByHandle(handle);
  if (!profile) return {};
  const name = profile.username || profile.handle;
  const path = `/u/${profile.handle}`;
  return {
    title: `${name} (@${profile.handle}) - Two Steps Studio`,
    alternates: {
      canonical: withLocale(path, lang),
      languages: { pl: withLocale(path, "pl"), en: withLocale(path, "en"), "x-default": withLocale(path, "pl") },
    },
    openGraph: { title: name, type: "profile", images: profile.avatar_url ? [{ url: profile.avatar_url }] : undefined },
  };
}

export default async function PublicProfilePage({ params }: Props) {
  const { lang: raw, handle } = await params;
  const lang = langOf(raw);
  const profile = await getProfileByHandle(handle);
  if (!profile) notFound();
  const [projects, achievements, nickColor] = await Promise.all([
    profile.show_projects ? listProfileProjects(profile.id) : Promise.resolve([]),
    profile.show_achievements ? listAchievements() : Promise.resolve([]),
    getNickColor(profile.equipped_nick_color),
  ]);
  return (
    <PublicProfileView profile={profile} projects={projects} achievements={achievements} nickColor={nickColor} lang={lang} />
  );
}
