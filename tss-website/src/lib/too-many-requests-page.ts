import type { Locale } from "@/lib/i18n";

const TEXT: Record<Locale, { title: string; lead: string; retry: string }> = {
  pl: { title: "Chwila przerwy", lead: "Z Twojej sieci przyszło bardzo dużo zapytań naraz. Strona wróci sama w ciągu minuty.", retry: "Spróbuj teraz" },
  en: { title: "A short break", lead: "Your network sent a lot of requests at once. The page will come back by itself within a minute.", retry: "Try now" },
};

/** What a person sees at the request limit. Plain HTML: the proxy answers
 *  before React, and every extra file would be one more request. */
export function tooManyRequestsPage(lang: Locale): string {
  const t = TEXT[lang];
  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<meta http-equiv="refresh" content="60">
<title>${t.title} - Two Steps Studio</title>
<style>
body{margin:0;min-height:100vh;display:grid;place-items:center;padding:1.5rem;box-sizing:border-box;background:#f7f4ee;color:#1a1a1a;font:1.125rem/1.5 system-ui,sans-serif}
main{max-width:30rem}
h1{margin:0 0 .75rem;font-size:2.75rem;line-height:1.05}
p{margin:0 0 1.75rem}
a{display:inline-block;padding:.75rem 1.5rem;border-radius:.75rem;background:#1bbdbd;color:#1a1a1a;font-weight:700;text-decoration:none}
a:focus-visible{outline:3px solid #1a1a1a;outline-offset:3px}
</style>
</head>
<body><main><h1>${t.title}</h1><p>${t.lead}</p><a href="">${t.retry}</a></main></body>
</html>`;
}
