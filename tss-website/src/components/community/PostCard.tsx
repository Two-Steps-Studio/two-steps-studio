import { smallAvatarUrl } from "@/lib/discord-avatar";
import Link from "next/link";
import { MessageCircle } from "lucide-react";
import type { Author, Post } from "@/lib/community";
import { withLocale, type Locale, intlLocale } from "@/lib/i18n";
import { pickText } from "@/lib/localized-text";
import { projectPath } from "@/lib/projects";
import { messages } from "@/locales";
import { DeleteButton } from "./DeleteButton";
import { ReactionBar } from "./ReactionBar";
import { ReportButton } from "./ReportButton";

export function formatPostTime(iso: string, lang: Locale): string {
  return new Date(iso).toLocaleString(intlLocale(lang), {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** Avatar + name, linked to /u/<handle> when the person has one. */
export function AuthorLine({ author, lang, time }: { author: Author | null; lang: Locale; time: string }) {
  const name = author?.username || author?.handle || "?";
  const inner = (
    <>
      {author?.avatar_url ? (
        <img src={smallAvatarUrl(author.avatar_url)} alt="" loading="lazy" className="size-9 shrink-0 rounded-full object-cover" />
      ) : (
        <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-full bg-ocean-bg font-bold text-ocean-ink">
          {name.slice(0, 1).toUpperCase()}
        </span>
      )}
      <span className="flex min-w-0 flex-col leading-tight">
        <span className="truncate font-semibold">{name}</span>
        <time dateTime={time} className="text-xs text-muted-foreground">{formatPostTime(time, lang)}</time>
      </span>
    </>
  );
  return author?.handle ? (
    <Link href={withLocale(`/u/${author.handle}`, lang)} className="flex min-w-0 items-center gap-3 hover:underline">
      {inner}
    </Link>
  ) : (
    <div className="flex min-w-0 items-center gap-3">{inner}</div>
  );
}

type Props = { post: Post; lang: Locale; viewerId: string | null; linkToPost?: boolean; showProject?: boolean };

export function PostCard({ post, lang, viewerId, linkToPost = true, showProject = true }: Props) {
  const tc = messages[lang].community;
  const own = viewerId === post.author_id;
  const projectTitle = post.project ? pickText(post.project.title_pl, post.project.title_en, lang).value : null;
  return (
    <article className="glass flex min-w-0 flex-col gap-3 rounded-[var(--radius-card)] p-4 md:p-5">
      <header className="flex items-start justify-between gap-3">
        <AuthorLine author={post.author} lang={lang} time={post.created_at} />
        {showProject && post.project && (
          <Link
            href={withLocale(projectPath(post.project), lang)}
            className="inline-flex max-w-[45%] shrink-0 items-center rounded-full bg-[var(--surface-hover)] px-3 py-1 text-xs font-semibold hover:underline"
          >
            <span className="truncate">{projectTitle}</span>
          </Link>
        )}
      </header>
      {post.hidden_at && (
        <p className="rounded-md bg-games-bg px-3 py-2 text-sm text-games-ink">{tc.hiddenNotice}</p>
      )}
      <p className="whitespace-pre-wrap break-words">{post.body}</p>
      {post.image_url && (
        <img src={post.image_url} alt="" loading="lazy" className="max-h-[480px] w-full rounded-lg object-cover" />
      )}
      {post.edited_at && <p className="text-xs text-muted-foreground">({tc.edited})</p>}
      <footer className="flex flex-wrap items-center justify-between gap-2">
        <ReactionBar
          postId={post.id}
          initialCounts={post.reactions}
          initialMine={post.mine}
          signedIn={!!viewerId}
        />
        <div className="flex items-center gap-1">
          {linkToPost && (
            <Link
              href={withLocale(`/community/${post.id}`, lang)}
              className="flex min-h-9 items-center gap-1.5 rounded-md px-3 text-sm text-muted-foreground hover:bg-[var(--surface-hover)]"
            >
              <MessageCircle className="size-4" aria-hidden />
              <span className="sr-only md:not-sr-only">{tc.comments}</span>
              <span className="tabular-nums">{post.comment_count}</span>
            </Link>
          )}
          {own ? (
            <DeleteButton table="posts" id={post.id} then={linkToPost ? undefined : "/community"} />
          ) : (
            viewerId && <ReportButton targetType="post" targetId={post.id} />
          )}
        </div>
      </footer>
    </article>
  );
}
