import Link from "next/link";
import type { Author, PostProject } from "@/lib/community";
import { withLocale, type Locale } from "@/lib/i18n";
import { pickText } from "@/lib/localized-text";
import { projectPath } from "@/lib/projects";
import { messages } from "@/locales";
import { pillClass } from "@/lib/pill";

/** Everyone and everything the visitor follows, each linked to its page, where it can be unfollowed. */
export function FollowingList({ people, projects, lang }: { people: Author[]; projects: PostProject[]; lang: Locale }) {
  const items = [
    ...people.flatMap((p) => (p.handle ? [{ href: `/u/${p.handle}`, label: `@${p.handle}` }] : [])),
    ...projects.map((p) => ({ href: projectPath(p), label: pickText(p.title_pl, p.title_en, lang).value })),
  ];
  return (
    <ul aria-label={messages[lang].community.following} className="flex flex-wrap gap-2">
      {items.map((item) => (
        <li key={item.href} className="max-w-full">
          <Link href={withLocale(item.href, lang)} className={pillClass(false)}>
            <span className="truncate">{item.label}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
