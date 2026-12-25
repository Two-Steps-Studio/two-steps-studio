import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { CommentForm } from "@/components/community/CommentForm";
import { DeleteButton } from "@/components/community/DeleteButton";
import { AuthorLine, PostCard } from "@/components/community/PostCard";
import { ReportButton } from "@/components/community/ReportButton";
import { getPost, getViewerId, listComments } from "@/lib/community-data";
import { DEFAULT_LOCALE, isLocale, withLocale, type Locale } from "@/lib/i18n";
import { messages } from "@/locales";
import { excerpt } from "@/lib/journal";
import { islandOgImage } from "@/components/projects/island-theme";
import { SITE_ORIGIN } from "@/lib/site-url";

type Props = { params: Promise<{ lang: string; id: string }> };

const langOf = (lang: string): Locale => (isLocale(lang) ? lang : DEFAULT_LOCALE);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang: raw, id } = await params;
  const lang = langOf(raw);
  const post = await getPost(id);
  if (!post) return {};
  const name = post.author?.username || post.author?.handle || "TSS";
  return {
    // Cut on a word with an ellipsis, not mid-word with a stray space.
    title: `${name}: ${excerpt(post.body, 60)} - Two Steps Studio`,
    description: excerpt(post.body),
    // Hidden posts must never be indexed; the rest are fine to index.
    robots: post.hidden_at ? { index: false } : undefined,
    alternates: { canonical: withLocale(`/community/${post.id}`, lang) },
    // Link previews show the post's own picture, else its project's island.
    openGraph: {
      title: name,
      description: excerpt(post.body),
      type: "article",
      images: [post.image_url && !post.hidden_at ? { url: post.image_url } : islandOgImage(post.project?.island ?? "studio")],
    },
  };
}

export default async function PostPage({ params }: Props) {
  const { lang: raw, id } = await params;
  const lang = langOf(raw);
  const post = await getPost(id);
  if (!post) notFound();
  const t = messages[lang].community;
  const [comments, viewerId] = await Promise.all([listComments(post.id), getViewerId()]);
  const visibleComments = (comments ?? []).filter((c) => !c.hidden_at);

  // schema.org for forum threads, so search engines read the post, its
  // author and its replies. Hidden posts get none (they are noindex anyway).
  const person = (a: (typeof post)["author"]) => ({
    "@type": "Person",
    name: a?.username || a?.handle || "TSS",
    url: a?.handle ? `${SITE_ORIGIN}/${lang}/u/${a.handle}` : undefined,
  });
  const jsonLd = post.hidden_at
    ? null
    : {
        "@context": "https://schema.org",
        "@type": "DiscussionForumPosting",
        url: `${SITE_ORIGIN}/${lang}/community/${post.id}`,
        text: post.body,
        image: post.image_url ?? undefined,
        datePublished: post.created_at,
        dateModified: post.edited_at ?? undefined,
        author: person(post.author),
        interactionStatistic: {
          "@type": "InteractionCounter",
          interactionType: "https://schema.org/CommentAction",
          userInteractionCount: visibleComments.length,
        },
        comment: visibleComments.map((c) => ({
          "@type": "Comment",
          text: c.body,
          datePublished: c.created_at,
          author: person(c.author),
        })),
      };

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6 pt-4 md:pt-8">
      {jsonLd && (
        <script
          type="application/ld+json"
          // "<" escaped, so text from the post can never close the script tag.
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
        />
      )}
      <Link
        href={withLocale("/community", lang)}
        className="flex items-center gap-2 self-start text-sm text-muted-foreground hover:underline"
      >
        <ArrowLeft className="size-4" aria-hidden />
        {t.back}
      </Link>

      <h1 className="sr-only">
        {t.postBy.replace("{name}", post.author?.username || post.author?.handle || "TSS")}
      </h1>
      <PostCard post={post} lang={lang} viewerId={viewerId} linkToPost={false} />

      <section aria-labelledby="comments" className="flex flex-col gap-4">
        <h2 id="comments" className="text-2xl">
          {t.commentCount.replace("{count}", String(visibleComments.length))}
        </h2>
        {viewerId && !post.hidden_at && <CommentForm postId={post.id} />}
        {!comments ? (
          <p role="alert" className="text-sm text-destructive">{t.commentsFailed}</p>
        ) : comments.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t.noComments}</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {comments.map((c) => (
              <li key={c.id} className="glass flex flex-col gap-2 rounded-[var(--radius-card)] p-4">
                <AuthorLine author={c.author} lang={lang} time={c.created_at} />
                {c.hidden_at && <p className="text-xs text-games-ink">{t.hiddenNotice}</p>}
                <p className="whitespace-pre-wrap break-words text-sm">{c.body}</p>
                {viewerId && (
                  <div className="flex justify-end">
                    {viewerId === c.author_id || viewerId === post.author_id ? (
                      <DeleteButton table="post_comments" id={c.id} />
                    ) : (
                      <ReportButton targetType="comment" targetId={c.id} />
                    )}
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
