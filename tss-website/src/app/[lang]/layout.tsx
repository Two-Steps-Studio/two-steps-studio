
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LOCALES, isLocale } from "@/lib/i18n";
import { validateEnv } from "@/lib/env-validation";
import localFont from "next/font/local";
import { Titan_One } from "next/font/google";
import "../globals.css";
import { VisualEditsMessenger } from "orchids-visual-edits";
import ErrorReporter from "@/components/ErrorReporter";
import { Providers } from "@/components/Providers";
import AdminConsole from "@/components/AdminConsole";
import { TopBar } from "@/components/TopBar";
import { MobileHeader } from "@/components/MobileHeader";
import { BottomNavigation } from "@/components/BottomNavigation";
import PWAController from "@/components/PWAController";
import { PageTransition } from "@/components/PageTransition";
import ServiceWorkerRegister from "@/components/ServiceWorkerRegister";
import { OfflineBanner } from "@/components/OfflineBanner";
import InstallPrompt from "@/components/InstallPrompt";
import { PresencePing } from "@/components/presence-ping";
import { Footer } from "@/components/Footer";
import { SidebarLayout } from "@/components/SidebarLayout";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import Analytics from "@/components/Analytics";
import { SITE_OG_IMAGE } from "@/lib/page-metadata";

// Metropolis (Chris M. Simpson) - self-hosted from the @typehaus/metropolis
// webfont revival. Replaces the previous Space Grotesk / Outfit pairing as
// the single main font for both headings and body text - see
// src/fonts/metropolis/LICENSE.txt.
const metropolis = localFont({
  src: [
    { path: "../../fonts/metropolis/Metropolis-400.woff2", weight: "400", style: "normal" },
    { path: "../../fonts/metropolis/Metropolis-400-Italic.woff2", weight: "400", style: "italic" },
    { path: "../../fonts/metropolis/Metropolis-500.woff2", weight: "500", style: "normal" },
    { path: "../../fonts/metropolis/Metropolis-500-Italic.woff2", weight: "500", style: "italic" },
    { path: "../../fonts/metropolis/Metropolis-600.woff2", weight: "600", style: "normal" },
    { path: "../../fonts/metropolis/Metropolis-600-Italic.woff2", weight: "600", style: "italic" },
    { path: "../../fonts/metropolis/Metropolis-700.woff2", weight: "700", style: "normal" },
    { path: "../../fonts/metropolis/Metropolis-700-Italic.woff2", weight: "700", style: "italic" },
    { path: "../../fonts/metropolis/Metropolis-800.woff2", weight: "800", style: "normal" },
    { path: "../../fonts/metropolis/Metropolis-800-Italic.woff2", weight: "800", style: "italic" },
    { path: "../../fonts/metropolis/Metropolis-900.woff2", weight: "900", style: "normal" },
    { path: "../../fonts/metropolis/Metropolis-900-Italic.woff2", weight: "900", style: "italic" },
  ],
  variable: "--font-metropolis",
  display: "swap",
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
      'https://discord.gg/twostepsstudio',
    ],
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
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(generateJsonLd()) }}
        />
      </head>
      <body className="antialiased overflow-x-hidden" suppressHydrationWarning data-rendered-at={new Date().toISOString()}>
        <ErrorReporter />
        <Providers locale={lang}>
          <SidebarLayout />
          <PresencePing />
          <MobileHeader />
          <PWAController />
          <div className="flex-1 lg:ml-[240px] lg:border-l lg:border-[var(--border-color)] flex flex-col pt-[60px] transition-[margin] duration-300">
            <TopBar className="hidden lg:flex" />
            <main className="p-4 md:p-6 lg:p-8 pt-8 md:pt-12 pb-20 lg:pb-0 max-w-[1400px] mx-auto w-full flex-1 flex flex-col">
              <OfflineBanner />
              <ErrorBoundary>
                <PageTransition>
                  {children}
                </PageTransition>
              </ErrorBoundary>
            </main>
            <Footer />
          </div>
          <BottomNavigation />
          <AdminConsole />
        </Providers>
        <ServiceWorkerRegister />
        <InstallPrompt />
        <VisualEditsMessenger />
        <Analytics />
      </body>
    </html>
  );
}
