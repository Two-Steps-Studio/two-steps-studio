// /llms.txt - a short, plain-text map of the site for AI assistants and
// answer engines (llmstxt.org).
import { SITE_MARKDOWN } from "@/lib/agent-markdown";

export function GET() {
  return new Response(SITE_MARKDOWN, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=3600, s-maxage=3600",
    },
  });
}
