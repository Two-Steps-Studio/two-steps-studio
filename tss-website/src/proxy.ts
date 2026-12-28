import { type NextRequest, NextResponse } from "next/server";
import { getProfileId } from "@/lib/profile-id";
import { loginHref } from "@/lib/safe-next";
import { createServerClient } from "@supabase/ssr";
import { supabaseFetch } from "@/lib/supabase-fetch";
import { sharedCache } from "@/lib/shared-cache";
import { SITE_MARKDOWN, wantsMarkdown } from "@/lib/agent-markdown";
import { tooManyRequestsPage } from "@/lib/too-many-requests-page";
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

// Next.js loads the links in view in the background, about 40 requests for one
// page on a computer. They count separately, so that reading the site never
// uses up what page views and the API have. The browser sets Sec-Fetch-Dest
// itself; a script that fakes it only gets this second allowance.
const MAX_BACKGROUND_REQUESTS = 3000;

function checkRateLimit(request: NextRequest, ip: string): boolean {
  const background =
    request.headers.get("sec-fetch-dest") === "empty" && request.method === "GET" && !request.nextUrl.pathname.startsWith("/api/");
  return countRequest(background ? `background:${ip}` : ip, background ? MAX_BACKGROUND_REQUESTS : MAX_REQUESTS);
}

function countRequest(key: string, max: number): boolean {
  const now = Date.now();
  sweepRateLimits(now);
  const record = rateLimitStore.get(key);

  // No record yet, or the previous window expired: start a fresh window.
  if (!record || now >= record.resetTime) {
    rateLimitStore.set(key, { count: 1, resetTime: now + WINDOW_MS });
    return true;
  }

  if (record.count >= max) {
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

// --- Attack tools ---
// Only known vulnerability scanners are refused. Telling other clients apart
// by User-Agent used to block every non-browser one (curl, feed readers,
// AI agents fetching a page for a person, link checkers, Stripe webhooks)
// while any real scraper passed by sending a browser UA - all cost, no
// protection. The rate limit below covers everyone.
const ATTACK_TOOLS = /sqlmap|nikto|nuclei|nmap|masscan|zgrab|wpscan/i;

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

  if (ATTACK_TOOLS.test(request.headers.get("user-agent") || "")) {
    securityLog(request.url, "ATTACK_TOOL_BLOCKED", undefined, ip);
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  // Check request rate limit
  if (!checkRateLimit(request, ip)) {
    securityLog(request.url, "RATE_LIMIT_EXCEEDED", undefined, ip);
    const limited = { status: 429, headers: { "Retry-After": "60", "Cache-Control": "no-store" } };
    if (request.headers.get("sec-fetch-dest") === "document") {
      const lang = localeFromPath(request.nextUrl.pathname)
        ?? preferredLocale(request.cookies.get(LOCALE_COOKIE)?.value, request.headers.get("accept-language"));
      return new NextResponse(tooManyRequestsPage(lang), { ...limited, headers: { ...limited.headers, "Content-Type": "text/html; charset=utf-8" } });
    }
    return NextResponse.json({ error: "Too many requests. Please try again later." }, limited);
  }

  // The homepage has a markdown twin for AI agents: /index.md, or the
  // homepage itself for a client that asks for markdown. Link advertises
  // it and the sitemap; Vary keeps caches from mixing the two answers.
  const rawPath = request.nextUrl.pathname;
  const isHome = rawPath === "/" || rawPath === "/pl" || rawPath === "/en";
  const markHome = <T extends Response>(res: T): T => {
    if (isHome) {
      res.headers.set("Vary", "Accept");
      res.headers.set("Link", '</sitemap.xml>; rel="sitemap", </index.md>; rel="alternate"; type="text/markdown"');
    }
    return res;
  };
  if (rawPath === "/index.md" || (isHome && wantsMarkdown(request.headers.get("accept") || "", request.headers.get("user-agent") || ""))) {
    return new NextResponse(SITE_MARKDOWN, {
      headers: {
        "Content-Type": "text/markdown; charset=utf-8",
        "Vary": "Accept",
        "Cache-Control": "public, max-age=3600",
      },
    });
  }

  // Locale prefix (/pl, /en). Pages without one get redirected to the
  // visitor's language: cookie, then Accept-Language (see preferredLocale). API
  // routes, the OAuth callback and files (anything with an extension) have
  // no language and pass through.
  const hasNoLocaleScope =
    rawPath.startsWith("/api/") || rawPath.startsWith("/auth/") || /\.[a-z0-9]+$/i.test(rawPath);
  const locale = localeFromPath(rawPath);
  if (!locale && !hasNoLocaleScope) {
    const url = request.nextUrl.clone();
    url.pathname = withLocale(rawPath, preferredLocale(
      request.cookies.get(LOCALE_COOKIE)?.value,
      request.headers.get("accept-language")
    ));
    return markHome(NextResponse.redirect(url));
  }
  // Route checks below compare against unprefixed paths ("/profile").
  const pathname = stripLocale(rawPath);
  const localized = (path: string) => (locale ? withLocale(path, locale) : path);

  // Only create Supabase client if credentials exist
  let authId: string | null = null;
  let signedIn = false;
  let supabase = null;
  let response = NextResponse.next({
    request: {
      headers: request.headers,
    },
  });

  // PERF: supabase.auth.getUser() performs a network round-trip to Supabase
  // to validate the JWT (unlike getSession(), which reads locally), costing
  // ~100ms on every request for a signed-in user. Only a handful of path
  // prefixes below actually consult the session, so for everything else — most
  // notably /api/*, where each route already calls requireAuth() and would
  // repeat the very same lookup — skip the client entirely and return early.
  const AUTH_AWARE_PREFIXES = [
    "/profile", "/settings", "/notifications", "/team", // protected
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
    return markHome(remember(response));
  }

  // getUser() is a network round trip to Supabase Auth to validate the JWT
  // (~100-900ms measured live, worse under the project's current compute
  // strain - see get_unified_stats timeouts). It was called unconditionally
  // for every visitor to /games, /records, /dev, even anonymous ones with
  // no session cookie at all, whose result (null) was already knowable from
  // the request itself - every one of those visits paid the full round trip
  // for a check that could never have found a session. Skip creating the
  // client / calling the API entirely when there's no Supabase auth cookie
  // present; every branch below already treats a missing session correctly.
  const hasAuthCookie = request.cookies.getAll().some(
    (c) => c.name.startsWith("sb-") && c.name.includes("-auth-token")
  );

  if (hasAuthCookie && process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    supabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
      {
        global: { fetch: supabaseFetch },
        db: { retry: false },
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

    // getClaims() verifies the access token locally against the project's
    // ES256 signing key (refreshing it first if it expired), so a signed-in
    // navigation no longer waits for a round trip to Supabase Auth.
    const { data: claimsData } = await supabase.auth.getClaims();
    authId = claimsData?.claims?.sub ?? null;
    signedIn = !!authId;
  }

  // Protected routes
  const protectedRoutes = ["/profile", "/settings", "/notifications", "/team"];
  const isProtectedRoute = protectedRoutes.some((route) =>
    pathname.startsWith(route)
  );

  // Islands a person switched off in Settings. Every island link in view is
  // prefetched through here, so the answer is kept for a minute per person;
  // it costs a Supabase Auth call (identities give the Discord id that
  // profiles.id holds, see getProfileId) and a query.
  const island = pathname.startsWith("/games") ? "games" : pathname.startsWith("/records") ? "records" : null;
  if (island && authId && supabase) {
    const client = supabase;
    try {
      const profile = await sharedCache(`island-visibility:${authId}`, 60_000, async () => {
        const { data: auth, error: authError } = await client.auth.getUser();
        if (authError) throw authError;
        const { data, error } = await client
          .from("profiles")
          .select("games_visible, records_visible")
          .eq("id", getProfileId(auth.user))
          .maybeSingle();
        if (error) throw error;
        return data;
      });
      // Default to visible: no profile row yet (or a failed read) must not
      // lock a signed-in person out of a whole island.
      if (profile?.[`${island}_visible`] === false) {
        return NextResponse.redirect(new URL(localized(`/?category-disabled=${island}`), request.url));
      }
    } catch (error) {
      console.error("Island visibility check failed:", error);
    }
  }

  // Auth routes (redirect to profile if already logged in)
  const authRoutes = ["/login", "/registration"];
  const isAuthRoute = authRoutes.some((route) =>
    pathname.startsWith(route)
  );

  if (isProtectedRoute && !signedIn) {
    securityLog(request.url, "UNAUTHORIZED_ACCESS", undefined, ip, `Attempted access to: ${pathname}`);
    // ?next= brings them back here after signing in.
    return NextResponse.redirect(new URL(localized(loginHref(request.nextUrl.pathname + request.nextUrl.search)), request.url));
  }

  if (isAuthRoute && signedIn) {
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
