// /llms.txt - a short, plain-text map of the site for AI assistants and
// answer engines (llmstxt.org). Static: it only names public sections.
const BASE = "https://twostepsstudio.gg";

const BODY = `# Two Steps Studio

> Two Steps Studio is a small independent studio that makes games, music and tools together with its community. The site is in Polish (/pl) and English (/en).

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

## Optional
- [Sitemap](${BASE}/sitemap.xml)
`;

export function GET() {
  return new Response(BODY, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=3600, s-maxage=3600",
    },
  });
}
