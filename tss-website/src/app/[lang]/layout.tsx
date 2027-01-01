
import { messages } from "@/locales";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LOCALES, isLocale } from "@/lib/i18n";
import { validateEnv } from "@/lib/env-validation";
import localFont from "next/font/local";
import { Titan_One } from "next/font/google";
import "../globals.css";
import { Providers } from "@/components/Providers";
import { TopBar } from "@/components/TopBar";
import { MobileHeader } from "@/components/MobileHeader";
import { BottomNavigation } from "@/components/BottomNavigation";
import PWAController from "@/components/PWAController";
import { PageTransition } from "@/components/PageTransition";
import ServiceWorkerRegister from "@/components/ServiceWorkerRegister";
import { OfflineBanner } from "@/components/OfflineBanner";
import { PresencePing } from "@/components/presence-ping";
import { Footer } from "@/components/Footer";
import { SidebarLayout } from "@/components/SidebarLayout";
import Analytics from "@/components/Analytics";
import { CONTACT_EMAIL, DISCORD_URL, GITHUB_URL, LINKTREE_URL, YOUTUBE_URL } from "@/lib/links";
import { SITE_OG_IMAGE } from "@/lib/page-metadata";
import { AVIF_FALLBACK } from "@/lib/art";

// Metropolis (Chris M. Simpson) - self-hosted from the @typehaus/metropolis
// webfont revival. Replaces the previous Space Grotesk / Outfit pairing as
// the single main font for both headings and body text - see
// src/fonts/metropolis/LICENSE.txt.
const metropolis = localFont({
  src: [
    { path: "../../fonts/metropolis/Metropolis-400.woff2", weight: "400", style: "normal" },
    { path: "../../fonts/metropolis/Metropolis-500.woff2", weight: "500", style: "normal" },
    { path: "../../fonts/metropolis/Metropolis-600.woff2", weight: "600", style: "normal" },
    { path: "../../fonts/metropolis/Metropolis-700.woff2", weight: "700", style: "normal" },
    { path: "../../fonts/metropolis/Metropolis-800.woff2", weight: "800", style: "normal" },
    { path: "../../fonts/metropolis/Metropolis-900.woff2", weight: "900", style: "normal" },
  ],
  variable: "--font-metropolis",
  display: "swap",
  // 6 weights, no italic (kenic, 2026-12-09: no italics on the site).
  // Not preloaded: the browser downloads only the weights a page renders.
  preload: false,
});

// Display font for headings only: big and bubbly (owner's call
// 2026-12-08, replaces Bricolage Grotesque). Titan One was picked over
// Bagel Fat One / Sniglet / Lilita One because those ship without the
// Polish letters (ż, ł, ć, ę, ś, ą fall back to a serif). Downloaded at
// build time and self-hosted by next/font, so no request goes to Google.
const display = Titan_One({
  weight: "400",
  subsets: ["latin", "latin-ext"],
  variable: "--font-display-face",
  display: "swap",
});

// One honest sentence per language for search results and link previews
// (was "Welcome to Two Steps Studio" everywhere) - same line as the
// homepage lead.
const DESCRIPTIONS = {
  pl: "Gry, muzyka i narzędzia, robione przez małe studio Two Steps Studio i jego społeczność.",
  en: "Games, music and tools made by Two Steps Studio, a small studio, and its community.",
};

const baseMetadata: Metadata = {
  title: "Two Steps Studio",
  description: DESCRIPTIONS.pl,
  manifest: "/manifest.json",
  metadataBase: new URL('https://twostepsstudio.gg'),
  // Files already existed in public/ (favicon.ico, icon-192.png, icon-512.png)
  // but nothing declared them here, so Next.js never emitted a
  // <link rel="icon"> tag in <head>. Browsers still fell back to fetching
  // /favicon.ico implicitly, but Google Search requires an explicit icon
  // link to reliably show the site favicon next to search results.
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: "/icon-192.png",
  },
  // Without this, iOS Safari's data detectors auto-linkify anything that
  // looks like an email/phone/address in the page text - underlined,
  // blue, tap-to-compose - which is what made the email badge on /profile
  // look like a broken/unstyled link specifically on mobile Safari.
  formatDetection: {
    email: false,
    address: false,
    telephone: false,
  },
  openGraph: {
    title: 'Two Steps Studio',
    description: DESCRIPTIONS.pl,
    url: 'https://twostepsstudio.gg',
    siteName: 'Two Steps Studio',
    type: 'website',
    images: [SITE_OG_IMAGE],
  },
  twitter: { card: 'summary_large_image' },
};

export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> {
  const { lang } = await params;
  const description = lang === "en" ? DESCRIPTIONS.en : DESCRIPTIONS.pl;
  // No `alternates` here: every page inherited the homepage's hreflang
  // (pl -> /pl, en -> /en), telling search engines that /pl/games is a
  // translation of the homepage. Pages set their own (see page.tsx).
  return {
    ...baseMetadata,
    description,
    openGraph: { ...baseMetadata.openGraph, description, locale: lang === "en" ? "en_US" : "pl_PL" },
  };
}

export function generateJsonLd() {
  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: 'Two Steps Studio',
    url: 'https://twostepsstudio.gg',
    // /logo.png never existed (404); the 512px app icon does.
    logo: 'https://twostepsstudio.gg/icon-512.png',
    description: DESCRIPTIONS.en,
    sameAs: [
      DISCORD_URL,
      YOUTUBE_URL,
      GITHUB_URL,
      LINKTREE_URL,
    ],
    // The address shown on /contact.
    contactPoint: {
      '@type': 'ContactPoint',
      contactType: 'customer support',
      email: CONTACT_EMAIL,
      availableLanguage: ['Polish', 'English'],
    },
  };
}

export function generateStaticParams() {
  return LOCALES.map((lang) => ({ lang }));
}

export default async function RootLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ lang: string }>;
}) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  return (
    <html lang={lang} suppressHydrationWarning className={`${metropolis.variable} ${display.variable}`}>
      <head>
        <meta name="theme-color" content="#f7f4ee" />
        <script dangerouslySetInnerHTML={{ __html: AVIF_FALLBACK }} />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(generateJsonLd()) }}
        />
      </head>
      <body className="antialiased overflow-x-hidden" suppressHydrationWarning data-rendered-at={new Date().toISOString()}>
        {/* First Tab stop: jump past the sidebar and header to the page itself. */}
        <a
          href="#content"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-md focus:bg-[var(--card-bg)] focus:px-4 focus:py-2 focus:font-semibold focus:outline focus:outline-2 focus:outline-[var(--color-general)]"
        >
          {messages[lang].nav.skipToContent}
        </a>
        <Providers locale={lang}>
          <SidebarLayout />
          <PresencePing />
          <MobileHeader />
          <PWAController />
          <div className="flex-1 lg:ml-[240px] lg:border-l lg:border-[var(--border-color)] flex flex-col pt-[60px] transition-[margin] duration-300">
            <TopBar className="hidden lg:flex" />
            {/* A screen tall at least: while a page loads, the footer waits below and does not jump. */}
            <main id="content" tabIndex={-1} className="outline-none p-4 md:p-6 lg:p-8 pt-8 md:pt-12 pb-6 lg:pb-0 max-w-[1400px] mx-auto w-full min-h-[calc(100svh-60px)] flex-1 flex flex-col">
              <OfflineBanner />
              <PageTransition>
                {children}
              </PageTransition>
            </main>
            <Footer renderedYear={new Date().getFullYear()} />
          </div>
          <BottomNavigation />
        </Providers>
        <ServiceWorkerRegister />
        <Analytics />
      </body>
    </html>
  );
}
