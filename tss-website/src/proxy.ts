import { type NextRequest, NextResponse } from "next/server";
import { getProfileId } from "@/lib/profile-id";
import { loginHref } from "@/lib/safe-next";
import { createServerClient } from "@supabase/ssr";
import { LOCALE_COOKIE, localeFromPath, preferredLocale, stripLocale, withLocale } from "@/lib/i18n";

// --- Rate Limiting & Security ---
const rateLimitStore = new Map<string, { count: number; resetTime: number }>();
// This counts EVERY request through this middleware from one IP - not just
// logins/API calls, page navigations too - and several components poll
// /api/ping and /api/stats every few seconds. 100/min was calibrated for
// something like a login-brute-force guard, not general site traffic: one
// real visitor's background polling alone could approach it, and a shared
// home IP (two phones + a PC, same NAT) hitting it multiple times over adds
// up fast with no way for the window to ever catch up. The result wasn't a
// blocked attacker, it was every request - including /api/admin/auth -
// silently getting a 429 that the frontend read as "not an admin"/
// "no access", indistinguishable from a real permissions problem.
const MAX_REQUESTS = 600;
const WINDOW_MS = 60000; // 1 minute

// Expired windows are dropped once a minute, so long uptime (or someone
// rotating IPv6 addresses) can't grow the map without bound. Past the cap
// even live windows go: forgetting counts is cheaper than running out of memory.
const MAX_TRACKED_IPS = 100_000;
let lastSweep = 0;

function sweepRateLimits(now: number) {
  if (now - lastSweep < WINDOW_MS) return;
  lastSweep = now;
  for (const [ip, record] of rateLimitStore) {
    if (now >= record.resetTime) rateLimitStore.delete(ip);
  }
  if (rateLimitStore.size > MAX_TRACKED_IPS) rateLimitStore.clear();
}

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  sweepRateLimits(now);
  const record = rateLimitStore.get(ip);

  // No record yet, or the previous window expired: start a fresh window.
  if (!record || now >= record.resetTime) {
    rateLimitStore.set(ip, { count: 1, resetTime: now + WINDOW_MS });
    return true;
  }

  if (record.count >= MAX_REQUESTS) {
    return false;
  }

  record.count += 1;
  return true;
}

function getClientIp(request: NextRequest): string {
  // Behind the Cloudflare Tunnel the first X-Forwarded-For entry is
  // caller-controlled; CF-Connecting-IP is not (see getSanitizedClientIp).
  const cfIp = request.headers.get("cf-connecting-ip")?.trim();
  if (cfIp && /^[0-9a-f.:]+$/i.test(cfIp)) return cfIp;
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    // SECURITY: Sanitize IP address to prevent injection
    const ip = forwarded.split(",")[0].trim();
    // Basic IP validation
    const ipRegex = /^(?:(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.){3}(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)$|^::1$|^localhost$/;
    if (ipRegex.test(ip)) {
      return ip;
    }
  }
  const realIp = request.headers.get("x-real-ip");
  if (realIp) {
    const ip = realIp.trim();
    const ipRegex = /^(?:(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.){3}(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)$|^::1$|^localhost$/;
    if (ipRegex.test(ip)) {
      return ip;
    }
  }

  // Edge runtime's NextRequest has no underlying socket to fall back to —
  // without a forwarding header from the proxy in front of it, there is no
  // real client IP available here.
  return "unknown";
}

// --- Bot Detection & Protection ---
// Crawlers we want: search engines, AI search/answer engines (so the site
// can be cited in ChatGPT, Claude, Perplexity, Google AI Overviews) and
// link-preview bots (Discord, X, Slack... - a shared link with no preview
// card was the visible symptom of blocking them). They go through the
// normal flow below, locale redirect included - returning
// NextResponse.next() early used to send Googlebot to a 404 for any
// unprefixed URL like /games.
const ALLOWED_BOTS =
  /googlebot|google-inspectiontool|storebot-google|bingbot|duckduckbot|applebot|yandex|baiduspider|gptbot|oai-searchbot|chatgpt-user|claudebot|claude-user|claude-searchbot|perplexitybot|perplexity-user|ccbot|discordbot|twitterbot|slackbot|linkedinbot|telegrambot|whatsapp|facebookexternalhit|meta-externalagent|redditbot|mastodon|embedly/i;

const BOT_PATTERNS = [
  /bot|crawler|spider|scraper/i,
  /curl|wget|python|ruby|perl|node\.js|java/i,
  /sqlmap|nikto|nuclei|nmap/i,
];

async function detectBot(request: NextRequest): Promise<{ isBot: boolean; botType: string | null }> {
  const ua = request.headers.get("user-agent") || "";

  // Check for bot patterns. botType carries the *full* user-agent (not just
  // the matched keyword) so the allow-list check below can actually see
  // "Googlebot"/"Bingbot"/etc. - matching only the keyword (e.g. "bot" out
  // of "Googlebot") meant every real search-engine crawler fell through to
  // the default "block unknown bots" branch instead of being allowed.
  for (const pattern of BOT_PATTERNS) {
    if (pattern.test(ua)) {
      return { isBot: true, botType: ua || 'unknown-bot' };
    }
  }

  // Check for suspicious header combinations
  const accept = request.headers.get("accept") || "";
  if (accept.includes('*/*') && !ua.includes('Mozilla')) {
    return { isBot: true, botType: 'suspicious-accept' };
  }

  return { isBot: false, botType: null };
}

function handleBotRequest(request: NextRequest, botType: string): NextResponse {
  // Log bot detection
  const ip = getClientIp(request);
  console.log(`[${new Date().toISOString()}] [BOT-DETECTION] Blocked: ${botType} from ${ip}`);

  // Rate limit for bots (stricter)
  if (rateLimitStore.has(ip) && rateLimitStore.get(ip)!.count >= MAX_REQUESTS) {
    return NextResponse.json(
      { error: "Too many requests. Please try again later." },
      { status: 429, headers: { "Retry-After": "60" } }
    );
  }

  // Block known attack tools immediately
  if (/sqlmap|nikto|nuclei/i.test(botType)) {
    return NextResponse.json(
      { error: "Forbidden" },
      { status: 403, headers: { "X-Content-Type-Options": "nosniff" } }
    );
  }

  // Warn about scraper/crawler
  if (/crawler|scraper/i.test(botType)) {
    return NextResponse.json(
      { error: "Scraping is disabled on this site" },
      { status: 403 }
    );
  }

  // Default: block unknown bots
  return NextResponse.json(
    { error: "Access denied" },
    { status: 403 }
  );
}

// --- Logging for security monitoring ---
const securityLog = (endpoint: string, action: string, user?: string, ip?: string, details?: string) => {
  const logEntry = `[${new Date().toISOString()}] [SECURITY] ${action} - ${endpoint} | User: ${user || 'N/A'} | IP: ${ip || 'N/A'}${details ? ` | ${details}` : ''}`;
  console.log(logEntry);
};

export async function proxy(request: NextRequest) {
  const ip = getClientIp(request);

  // Security headers (CSP, HSTS, X-Frame-Options, etc.) live in
  // next.config.ts's headers() instead of here - a HeadersInit object used
  // to be built in this function but never applied to any response (no
  // response.headers.set() call, no NextResponse.next({headers}) using it),
  // so it silently did nothing. Confirmed live: the site's actual CSP is
  // next.config.ts's, not the stricter one this dead code implied. Removed
  // rather than left as a misleading no-op.

  // The External API (/api/v1/*) exists specifically for non-browser
  // clients authenticated by an API key, not a session - but BOT_PATTERNS
  // matches on User-Agent substrings like "curl", "python", "node.js",
  // exactly what real API clients send. Bot detection here was blocking
  // every legitimate integration with a 403 before its request ever reached
  // authenticateApiKey() (verified live). The Authorization/X-API-Key check
  // in the route itself is the real gate for this namespace.
  const isExternalApiRoute = request.nextUrl.pathname.startsWith("/api/v1/");

  // Stripe's webhook delivery sends "Accept: */*" with a non-browser
  // User-Agent, which the "suspicious-accept" heuristic below treats as a
  // bot (403) - so no payment ever got marked paid. The route verifies the
  // stripe-signature header itself, which is the real gate.
  const isStripeWebhook = request.nextUrl.pathname === "/api/stripe/webhook";

  // Docker HEALTHCHECK and uptime monitors are non-browser clients by
  // definition; the route returns nothing but { ok: true }.
  const isHealthCheck = request.nextUrl.pathname === "/api/health";

  // Feed readers (Feedly, Inoreader, Miniflux...) rarely say "Mozilla" and
  // send Accept: */*, so the heuristics below would block every one of them.
  const isFeed = /^\/(pl|en)\/journal\/feed\.xml$/.test(request.nextUrl.pathname);

  // Detect bots before rate limiting
  if (!isExternalApiRoute && !isStripeWebhook && !isHealthCheck && !isFeed) {
    const botDetection = await detectBot(request);
    const isAllowedBot = ALLOWED_BOTS.test(request.headers.get("user-agent") || "");
    if (botDetection.isBot && !isAllowedBot) {
      return handleBotRequest(request, botDetection.botType || '');
    }
  }

  // Check request rate limit
  if (!checkRateLimit(ip)) {
    securityLog(request.url, "RATE_LIMIT_EXCEEDED", undefined, ip);
    return NextResponse.json(
      { error: "Too many requests. Please try again later." },
      { status: 429, headers: { "Retry-After": "60" } }
    );
  }

  // Locale prefix (/pl, /en). Pages without one get redirected to the
  // visitor's language: cookie, then Accept-Language, then Polish. API
  // routes, the OAuth callback and files (anything with an extension) have
  // no language and pass through.
  const rawPath = request.nextUrl.pathname;
  const hasNoLocaleScope =
    rawPath.startsWith("/api/") || rawPath.startsWith("/auth/") || /\.[a-z0-9]+$/i.test(rawPath);
  const locale = localeFromPath(rawPath);
  if (!locale && !hasNoLocaleScope) {
    const url = request.nextUrl.clone();
    url.pathname = withLocale(rawPath, preferredLocale(
      request.cookies.get(LOCALE_COOKIE)?.value,
      request.headers.get("accept-language")
    ));
    return NextResponse.redirect(url);
  }
  // Route checks below compare against unprefixed paths ("/profile").
  const pathname = stripLocale(rawPath);
  const localized = (path: string) => (locale ? withLocale(path, locale) : path);

  // Only create Supabase client if credentials exist
  let user = null;
  let supabase = null;
  let response = NextResponse.next({
    request: {
      headers: request.headers,
    },
  });

  // PERF: supabase.auth.getUser() performs a network round-trip to Supabase
  // to validate the JWT (unlike getSession(), which reads locally), costing
  // ~100ms on every request for a signed-in user. Only a handful of path
  // prefixes below actually consult `user`, so for everything else — most
  // notably /api/*, where each route already calls requireAuth() and would
  // repeat the very same lookup — skip the client entirely and return early.
  const AUTH_AWARE_PREFIXES = [
    "/profile", "/settings", "/notifications", // protected
    "/login", "/registration",                    // redirect-if-signed-in
    "/dev", "/games", "/records",                 // project access + category visibility
  ];
  // Remember the language in the URL for unprefixed links and the next visit.
  const remember = (res: NextResponse) => {
    if (locale && request.cookies.get(LOCALE_COOKIE)?.value !== locale) {
      res.cookies.set(LOCALE_COOKIE, locale, { path: "/", maxAge: 31536000, sameSite: "lax" });
    }
    return res;
  };
  if (!AUTH_AWARE_PREFIXES.some((prefix) => pathname.startsWith(prefix))) {
    return remember(response);
  }

  // getUser() is a network round trip to Supabase Auth to validate the JWT
  // (~100-900ms measured live, worse under the project's current compute
  // strain - see get_unified_stats timeouts). It was called unconditionally
  // for every visitor to /games, /records, /dev, even anonymous ones with
  // no session cookie at all, whose result (null) was already knowable from
  // the request itself - every one of those visits paid the full round trip
  // for a check that could never have found a session. Skip creating the
  // client / calling the API entirely when there's no Supabase auth cookie
  // present; every branch below already treats a missing `user` correctly.
  const hasAuthCookie = request.cookies.getAll().some(
    (c) => c.name.startsWith("sb-") && c.name.includes("-auth-token")
  );

  if (hasAuthCookie && process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    supabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
      {
        cookies: {
          getAll() {
            return request.cookies.getAll();
          },
          setAll(cookiesToSet) {
            cookiesToSet.forEach(({ name, value, options }) =>
              request.cookies.set(name, value)
            );
            response = NextResponse.next({
              request: {
                headers: request.headers,
              },
            });
            cookiesToSet.forEach(({ name, value, options }) =>
              response.cookies.set(name, value, options)
            );
          },
        },
      }
    );

    user = (await supabase.auth.getUser()).data.user;
  }

  // Protected routes
  const protectedRoutes = ["/profile", "/settings", "/notifications"];
  const isProtectedRoute = protectedRoutes.some((route) =>
    pathname.startsWith(route)
  );

  // profiles.id is the Discord snowflake (see getProfileId), not
  // the Supabase Auth UUID — user.id never matched the real row for a
  // Discord-linked account, so `profile` below was always null and every
  // logged-in Discord user got redirected away from /games and /records
  // via the `!profile` branch, regardless of their actual setting.
  const discordId = user ? getProfileId(user) : null;

  // Games routes - check if Games category is visible
  const isGamesRoute = pathname.startsWith("/games");
  if (isGamesRoute && user && supabase) {
    try {
      const { data: profile } = await supabase
        .from("profiles")
        .select("games_visible")
        .eq("id", discordId)
        .single();

      // Default to visible: no profile row yet (or a failed read) must not
      // lock a signed-in person out of a whole island.
      if (profile?.games_visible === false) {
        return NextResponse.redirect(new URL(localized("/?category-disabled=games"), request.url));
      }
    } catch (error) {
      console.error("Games visibility check failed:", error);
    }
  }

  // Records routes - check if Records category is visible
  const isRecordsRoute = pathname.startsWith("/records");
  if (isRecordsRoute && user && supabase) {
    try {
      const { data: profile } = await supabase
        .from("profiles")
        .select("records_visible")
        .eq("id", discordId)
        .single();

      // Default to visible: no profile row yet (or a failed read) must not
      // lock a signed-in person out of a whole island.
      if (profile?.records_visible === false) {
        return NextResponse.redirect(new URL(localized("/?category-disabled=records"), request.url));
      }
    } catch (error) {
      console.error("Records visibility check failed:", error);
    }
  }

  // Auth routes (redirect to profile if already logged in)
  const authRoutes = ["/login", "/registration"];
  const isAuthRoute = authRoutes.some((route) =>
    pathname.startsWith(route)
  );

  if (isProtectedRoute && !user) {
    securityLog(request.url, "UNAUTHORIZED_ACCESS", undefined, ip, `Attempted access to: ${pathname}`);
    // ?next= brings them back here after signing in.
    return NextResponse.redirect(new URL(localized(loginHref(request.nextUrl.pathname + request.nextUrl.search)), request.url));
  }

  if (isAuthRoute && user) {
    return NextResponse.redirect(new URL(localized("/profile"), request.url));
  }

  return remember(response);
}

export const config = {
  matcher: [
    /*
     * Match all request paths except for the ones starting with:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     * - api/ (API routes - handled separately if needed, or included)
     * - manifest.webmanifest (PWA manifest)
     * - ingest (PostHog proxy, see rewrites in next.config.ts)
     * Feel free to modify this pattern to include more paths.
     */
    "/((?!_next/static|_next/image|ingest|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|webmanifest)$|manifest.webmanifest).*)",
  ],
};
