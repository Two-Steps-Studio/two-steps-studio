import type { Metadata } from "next";
import { loginHref } from "@/lib/safe-next";
import Link from "next/link";
import { FollowingList } from "@/components/community/FollowingList";
import { PostCard } from "@/components/community/PostCard";
import { PostComposer } from "@/components/community/PostComposer";
import { getViewerId, listFollowing, listMyProjects, listPosts } from "@/lib/community-data";
import { DEFAULT_LOCALE, isLocale, withLocale, type Locale } from "@/lib/i18n";
import { messages } from "@/locales";
import { pillClass } from "@/lib/pill";

type Props = {
  params: Promise<{ lang: string }>;
  searchParams: Promise<{ feed?: string; before?: string }>;
};

const langOf = (lang: string): Locale => (isLocale(lang) ? lang : DEFAULT_LOCALE);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const lang = langOf((await params).lang);
  const t = messages[lang].community;
  return {
    title: `${t.title} - Two Steps Studio`,
    description: t.lead,
    alternates: {
      canonical: withLocale("/community", lang),
      languages: { pl: "/pl/community", en: "/en/community", "x-default": "/pl/community" },
    },
  };
}

export default async function CommunityPage({ params, searchParams }: Props) {
  const lang = langOf((await params).lang);
  const { feed, before: rawBefore } = await searchParams;
  const t = messages[lang].community;
  const viewerId = await getViewerId();
  const following = feed === "following" && !!viewerId;
  const before = rawBefore && !Number.isNaN(Date.parse(rawBefore)) ? rawBefore : undefined;

  const [posts, myProjects, followed] = await Promise.all([
    listPosts(following ? { kind: "following", viewerId } : { kind: "all" }, before),
    viewerId ? listMyProjects(viewerId) : Promise.resolve([]),
    following ? listFollowing(viewerId) : Promise.resolve(null),
  ]);

  const base = following ? "/community?feed=following" : "/community";
  const filters = [
    { label: t.all, href: "/community", active: !following },
    ...(viewerId ? [{ label: t.following, href: "/community?feed=following", active: following }] : []),
  ];
  const last = posts.at(-1);
  const followsAny = !!followed && followed.people.length + followed.projects.length > 0;

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
      <header className="flex flex-col gap-3 pt-4 md:pt-8">
        <h1 className="break-words text-4xl sm:text-5xl tracking-tight md:text-7xl">{t.title}</h1>
        <p className="text-base text-muted-foreground md:text-lg">{t.lead}</p>
      </header>

      {viewerId ? (
        <>
          <PostComposer projects={myProjects} />
          <Link
            href={withLocale("/projects/new", lang)}
            className="-mt-3 self-end text-sm font-semibold text-ocean-ink hover:underline"
          >
            + {messages[lang].projectForm.newButton}
          </Link>
        </>
      ) : (
        <div className="glass flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-card)] p-4">
          <p className="text-sm">{t.signInToPost}</p>
          <Link
            href={withLocale(loginHref(withLocale("/community", lang)), lang)}
            className="rounded-md bg-[var(--text)] px-4 py-2 text-sm font-semibold text-[var(--bg)]"
          >
            {t.signIn}
          </Link>
        </div>
      )}

      {filters.length > 1 && (
        <nav aria-label={t.feedLabel} className="flex flex-wrap gap-2">
          {filters.map((f) => (
            <Link
              key={f.href}
              href={withLocale(f.href, lang)}
              aria-current={f.active ? "page" : undefined}
              className={pillClass(f.active)}
            >
              {f.label}
            </Link>
          ))}
        </nav>
      )}

      {followed && followsAny && <FollowingList {...followed} lang={lang} />}

      {posts.length > 0 ? (
        <div className="flex flex-col gap-4">
          {posts.map((p) => (
            <PostCard key={p.id} post={p} lang={lang} viewerId={viewerId} />
          ))}
        </div>
      ) : (
        <p className="glass rounded-[var(--radius-card)] p-8 text-center text-muted-foreground">
          {!following ? t.empty : followsAny ? t.noFollowedPosts : t.emptyFollowing}
        </p>
      )}

      {last && posts.length >= 20 && (
        <Link
          href={withLocale(`${base}${base.includes("?") ? "&" : "?"}before=${encodeURIComponent(last.created_at)}`, lang)}
          className="self-center rounded-full border border-[var(--border-color)] px-5 py-2 text-sm font-semibold hover:bg-[var(--surface-hover)]"
        >
          {t.more}
        </Link>
      )}
    </div>
  );
}
