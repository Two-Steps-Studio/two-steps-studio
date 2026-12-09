import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { FollowButton } from "@/components/community/FollowButton";
import { PostsSection } from "@/components/community/PostsSection";
import { PublicProfileView } from "@/components/profile/PublicProfileView";
import { getFollowState, getViewerId } from "@/lib/community-data";
import { DEFAULT_LOCALE, isLocale, withLocale, type Locale } from "@/lib/i18n";
import { getNickColor, getProfileByHandle, listAchievements, listProfileProjects } from "@/lib/profiles-data";
import { islandOgImage } from "@/components/projects/island-theme";
import { messages } from "@/locales";

type Props = { params: Promise<{ lang: string; handle: string }> };

const langOf = (lang: string): Locale => (isLocale(lang) ? lang : DEFAULT_LOCALE);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang: raw, handle } = await params;
  const lang = langOf(raw);
  const profile = await getProfileByHandle(handle);
  if (!profile) return {};
  const name = profile.username || profile.handle;
  const path = `/u/${profile.handle}`;
  const description = messages[lang].publicProfile.metaDescription.replace("{name}", name);
  return {
    title: `${name} (@${profile.handle}) - Two Steps Studio`,
    description,
    alternates: {
      canonical: withLocale(path, lang),
      languages: { pl: withLocale(path, "pl"), en: withLocale(path, "en"), "x-default": withLocale(path, "pl") },
    },
    // No avatar: the link preview uses the island the person picked for their profile.
    openGraph: {
      title: name,
      description,
      type: "profile",
      images: [profile.avatar_url ? { url: profile.avatar_url } : islandOgImage(profile.profile_island ?? "studio")],
    },
  };
}

export default async function PublicProfilePage({ params }: Props) {
  const { lang: raw, handle } = await params;
  const lang = langOf(raw);
  const profile = await getProfileByHandle(handle);
  if (!profile) notFound();
  const [projects, achievements, nickColor, follow, viewerId] = await Promise.all([
    profile.show_projects ? listProfileProjects(profile.id) : Promise.resolve([]),
    profile.show_achievements ? listAchievements() : Promise.resolve([]),
    getNickColor(profile.equipped_nick_color),
    getFollowState({ profileId: profile.id }),
    getViewerId(),
  ]);
  return (
    <PublicProfileView
      profile={profile}
      projects={projects}
      achievements={achievements}
      nickColor={nickColor}
      lang={lang}
      actions={
        viewerId !== profile.id && (
          <FollowButton
            target={{ profileId: profile.id }}
            initialFollowing={follow.following}
            initialCount={follow.count}
            signedIn={!!viewerId}
          />
        )
      }
    >
      <PostsSection filter={{ kind: "author", profileId: profile.id }} lang={lang} />
    </PublicProfileView>
  );
}
