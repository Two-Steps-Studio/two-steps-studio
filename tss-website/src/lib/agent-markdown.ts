// The site described in markdown for AI agents: served as /llms.txt
// (llmstxt.org), as /index.md and as the homepage to a client that asks for
// markdown (see proxy.ts). Static: it only names public sections.
const BASE = "https://twostepsstudio.gg";

export const SITE_MARKDOWN = `# Two Steps Studio

> Two Steps Studio is a small independent studio that makes games, music and tools together with its community. The site is in Polish (/pl) and English (/en).

## When to use this site
- Questions about the studio's games, music (beats, albums, podcasts) and dev tools, and where to play, listen to or download them.
- The studio's latest news and devlogs: the Journal, also as an RSS feed at ${BASE}/en/journal/feed.xml.
- Joining the community: the Discord server, recruitment, contact.
- There is no public API: read the pages below. Everything listed here is public and needs no account.

## Sections
- [Discover](${BASE}/en): the studio's islands (departments) and featured projects
- [Games](${BASE}/en/games): games made by the studio and the community
- [Records](${BASE}/en/records): music, beats and podcasts
- [Dev](${BASE}/en/dev): development tools and technical projects
- [Studio](${BASE}/en/studio): the studio itself
- [Journal](${BASE}/en/journal): news, devlogs and announcements

## About
- [Contact](${BASE}/en/contact)
- [Recruitment](${BASE}/en/recruitment)
- [Download the desktop app](${BASE}/en/download)
- [Privacy policy](${BASE}/en/privacy)
- [Terms of service](${BASE}/en/terms)
- [Discord](https://discord.gg/twostepsstudio)
- [Source code on GitHub](https://github.com/Two-Steps-Studio/two-steps-studio)

## Optional
- [Sitemap](${BASE}/sitemap.xml)
`;

// Agents that fetch a page because a person asked them to.
const USER_AGENTS_FOR_PEOPLE = /chatgpt-user|claude-user|perplexity-user/i;

// Browsers never list text/markdown, so asking for it is a clear signal. An
// agent fetching for a person gets markdown too, unless it asks for HTML.
export function wantsMarkdown(accept: string, userAgent: string): boolean {
  if (accept.includes("text/markdown")) return true;
  return USER_AGENTS_FOR_PEOPLE.test(userAgent) && !accept.includes("text/html");
}
