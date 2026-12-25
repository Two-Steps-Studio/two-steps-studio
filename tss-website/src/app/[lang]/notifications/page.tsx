import type { Metadata } from "next";
import { loginHref } from "@/lib/safe-next";
import Link from "next/link";
import { AtSign, Flame, FolderOpen, MessageCircle, ShieldCheck, UserPlus } from "lucide-react";
import { MarkAllRead } from "@/components/notifications/MarkAllRead";
import { formatPostTime } from "@/components/community/PostCard";
import { REACTIONS } from "@/lib/community";
import { getViewerId } from "@/lib/community-data";
import { DEFAULT_LOCALE, isLocale, withLocale, type Locale } from "@/lib/i18n";
import { pickText } from "@/lib/localized-text";
import { listNotifications, type Notification } from "@/lib/notifications-data";
import { messages } from "@/locales";
import { cn } from "@/lib/utils";

type Props = { params: Promise<{ lang: string }> };

const langOf = (lang: string): Locale => (isLocale(lang) ? lang : DEFAULT_LOCALE);

const ICONS = {
  comment: MessageCircle,
  reaction: Flame,
  follow: UserPlus,
  project_post: FolderOpen,
  invite: AtSign,
  moderation: ShieldCheck,
} as const;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const lang = langOf((await params).lang);
  return { title: `${messages[lang].inbox.title} - Two Steps Studio`, robots: { index: false } };
}

function describe(n: Notification, lang: Locale): { text: string; href: string | null } {
  const t = messages[lang].inbox;
  const actor = n.actor?.username || n.actor?.handle || t.someone;
  const project = (n.project && pickText(n.project.title_pl, n.project.title_en, lang).value) || "?";
  const reaction = REACTIONS.find((r) => r.kind === n.data.reaction)?.emoji ?? "";
  const post = n.post_id ? `/community/${n.post_id}` : null;
  switch (n.kind) {
    case "comment":
      return { text: t.kinds.comment.replace("{actor}", actor), href: post };
    case "reaction":
      return { text: t.kinds.reaction.replace("{actor}", actor).replace("{reaction}", reaction), href: post };
    case "follow":
      return { text: t.kinds.follow.replace("{actor}", actor), href: n.actor?.handle ? `/u/${n.actor.handle}` : null };
    case "project_post":
      return { text: t.kinds.project_post.replace("{actor}", actor).replace("{project}", project), href: post };
    case "invite":
      return { text: t.kinds.invite.replace("{actor}", actor).replace("{project}", project), href: "/profile" };
    case "moderation":
      return {
        text: n.data.action === "restored" ? t.kinds.moderationRestored : t.kinds.moderationHidden,
        href: post,
      };
  }
}

export default async function NotificationsPage({ params }: Props) {
  const lang = langOf((await params).lang);
  const t = messages[lang].inbox;
  const [viewerId, items] = await Promise.all([getViewerId(), listNotifications()]);
  const unread = items.filter((n) => !n.read_at).length;

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6 pt-4 md:pt-8">
      <header className="flex flex-col gap-3">
        <h1 className="break-words text-4xl tracking-tight sm:text-5xl md:text-7xl">{t.title}</h1>
        <p className="text-muted-foreground">{t.lead}</p>
        {viewerId && (
          <Link href={withLocale("/settings#notifications", lang)} className="w-fit text-sm font-semibold text-ocean-ink hover:underline">
            {t.settingsLink}
          </Link>
        )}
      </header>
      {!viewerId ? (
        <Link href={withLocale(loginHref("/notifications"), lang)} className="glass rounded-[var(--radius-card)] p-6 font-semibold hover:underline">
          {t.signIn}
        </Link>
      ) : items.length === 0 ? (
        <p className="glass rounded-[var(--radius-card)] p-8 text-center text-muted-foreground">{t.empty}</p>
      ) : (
        <ul className="glass flex flex-col divide-y divide-[var(--border-color)] overflow-hidden rounded-[var(--radius-card)]">
          {items.map((n) => {
            const { text, href } = describe(n, lang);
            const Icon = ICONS[n.kind];
            const body = (
              <>
                <span
                  aria-hidden
                  className={cn(
                    "grid size-9 shrink-0 place-items-center rounded-full",
                    n.read_at ? "bg-[var(--surface-hover)]" : "bg-ocean-bg text-ocean-ink"
                  )}
                >
                  <Icon className="size-4" />
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className={cn("text-sm", !n.read_at && "font-semibold")}>{text}</span>
                  {n.data.excerpt && <span className="truncate text-sm text-muted-foreground">{n.data.excerpt}</span>}
                  <time dateTime={n.created_at} className="text-xs text-muted-foreground">
                    {formatPostTime(n.created_at, lang)}
                  </time>
                </span>
                {!n.read_at && <span className="mt-2 size-2 shrink-0 rounded-full bg-ocean-ink" aria-hidden />}
              </>
            );
            return (
              <li key={n.id}>
                {href ? (
                  <Link href={withLocale(href, lang)} className="flex items-start gap-3 p-4 hover:bg-[var(--surface-hover)]">
                    {body}
                  </Link>
                ) : (
                  <div className="flex items-start gap-3 p-4">{body}</div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {viewerId && <MarkAllRead recipientId={viewerId} unread={unread} />}
    </div>
  );
}
