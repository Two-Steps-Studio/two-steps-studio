import { getViewerId, listPosts, type FeedFilter } from "@/lib/community-data";
import type { Locale } from "@/lib/i18n";
import { messages } from "@/locales";
import { PostCard } from "./PostCard";
import { PostComposer } from "./PostComposer";

/**
 * Latest community posts of one person or one project, for their pages.
 * `composerProject`: members of that project get a composer for it here.
 */
export async function PostsSection({
  filter,
  lang,
  composerProject,
}: {
  filter: Extract<FeedFilter, { kind: "author" } | { kind: "project" }>;
  lang: Locale;
  composerProject?: { id: string; title: string } | null;
}) {
  const t = messages[lang].community;
  const [posts, viewerId] = await Promise.all([listPosts(filter).catch(() => []), getViewerId()]);
  if (posts.length === 0 && !composerProject) return null;
  return (
    <section aria-labelledby="community-posts" className="flex flex-col gap-4">
      <h2 id="community-posts" className="text-2xl">{t.posts}</h2>
      {composerProject && <PostComposer projects={[composerProject]} defaultProjectId={composerProject.id} />}
      {posts.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t.noPosts}</p>
      ) : (
        posts.slice(0, 10).map((p) => <PostCard key={p.id} post={p} lang={lang} viewerId={viewerId} showProject={filter.kind !== "project"} />)
      )}
    </section>
  );
}
