import type { Metadata } from "next";
import Image from "next/image";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import Link from "@/components/locale-link";
import { SplitSection } from "@/components/SplitSection";
import { PluginDownloads } from "@/components/plugins/PluginDownloads";
import { PluginManager } from "@/components/plugins/PluginManager";
import { PluginTiles } from "@/components/projects/IslandPlugins";
import { ISLAND_THEME } from "@/components/projects/island-theme";
import { windowsInstaller } from "@/lib/audio-plugins";
import { getAudioPlugins } from "@/lib/audio-plugins-server";
import { DEFAULT_LOCALE, isLocale, withLocale, type Locale } from "@/lib/i18n";
import { formatDate } from "@/lib/journal";
import { localeAlternates, SITE_OG_IMAGE } from "@/lib/page-metadata";
import { PLUGIN_INFO } from "@/lib/plugin-info";
import { SITE_ORIGIN } from "@/lib/site-url";
import { cn } from "@/lib/utils";
import { messages } from "@/locales";

// One plugin: the page an ad, a video or a friend can link to.

type Props = { params: Promise<{ lang: string; slug: string }> };

const theme = ISLAND_THEME.records;
const langOf = (lang: string): Locale => (isLocale(lang) ? lang : DEFAULT_LOCALE);
const pathOf = (slug: string) => `/records/plugins/${slug}`;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang: raw, slug } = await params;
  const lang = langOf(raw);
  await connection();
  const plugin = (await getAudioPlugins().catch(() => null))?.find((p) => p.slug === slug);
  if (!plugin) return {};
  const info = PLUGIN_INFO[slug];
  const title = `${plugin.name} - Two Steps Studio`;
  const description = info?.about[lang];
  return {
    title,
    description,
    alternates: localeAlternates(pathOf(slug), lang),
    openGraph: {
      title: plugin.name,
      description,
      url: withLocale(pathOf(slug), lang),
      images: [info ? { url: info.image, width: info.width, height: info.height } : SITE_OG_IMAGE],
    },
  };
}

export default async function PluginPage({ params }: Props) {
  const { lang: raw, slug } = await params;
  const lang = langOf(raw);
  // Per request, like the list: the build has no token for the releases.
  await connection();
  const plugins = (await getAudioPlugins()) ?? [];
  const plugin = plugins.find((p) => p.slug === slug);
  if (!plugin) notFound();

  const t = messages[lang].recordsPlugins;
  const info = PLUGIN_INFO[slug];
  const others = plugins.filter((p) => p.slug !== slug);
  const steps = info ? [...t.steps, info.use[lang]] : t.steps;
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: plugin.name,
    description: info?.about[lang],
    applicationCategory: "MultimediaApplication",
    operatingSystem: "Windows",
    softwareVersion: plugin.version,
    url: `${SITE_ORIGIN}${withLocale(pathOf(slug), lang)}`,
    image: info ? `${SITE_ORIGIN}${info.image}` : undefined,
    offers: { "@type": "Offer", price: 0, priceCurrency: "PLN" },
  };

  return (
    <article className={cn("flex flex-col gap-16 md:gap-20", theme.accent)}>
      {/* "<" escaped, so release texts can never close the script tag. */}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />

      <header className={cn("grid items-center gap-8 rounded-[var(--radius-card)] p-6 md:p-10 xl:grid-cols-2 xl:gap-12", theme.poster)}>
        <div className="flex min-w-0 flex-col items-start gap-4">
          <Link href="/records/plugins" className="inline-flex items-center gap-1 text-sm font-semibold hover:underline">
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            {t.back}
          </Link>
          <h1 className="headline break-words text-4xl sm:text-5xl lg:text-6xl">{plugin.name}</h1>
          {info && <p className="max-w-xl text-lg font-medium">{info.about[lang]}</p>}
          <a href="#download" className="inline-flex min-h-12 items-center rounded-xl bg-on-accent px-6 font-semibold text-white hover:bg-on-accent/85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-on-accent">
            {t.files}
          </a>
        </div>
        {info && (
          <Image
            src={info.image}
            width={info.width}
            height={info.height}
            sizes="(min-width: 1280px) 40vw, 100vw"
            preload
            alt={`${t.windowAlt} ${plugin.name}`}
            className="h-auto w-full rounded-xl"
          />
        )}
      </header>

      {info && (
        <SplitSection id="does" title={t.more}>
          <dl className="grid gap-x-10 gap-y-8 sm:grid-cols-2">
            {info.does[lang].map((f) => (
              <div key={f.title} className="flex flex-col gap-2 border-t-4 border-[var(--accent)] pt-4">
                <dt className="text-xl font-bold">{f.title}</dt>
                <dd className="text-[var(--text-muted)]">{f.text}</dd>
              </div>
            ))}
          </dl>
        </SplitSection>
      )}

      <SplitSection id="download" title={t.files} lead={t.license}>
        <div className="flex flex-col gap-8">
          <div className="flex flex-col gap-4 rounded-[var(--radius-card)] border border-[var(--border-color)] bg-[var(--card-bg)] p-6 shadow-[var(--shadow-card)]">
            <p className="text-sm text-[var(--text-muted)]">
              {t.version} {plugin.version}
              {plugin.releasedAt && ` · ${formatDate(plugin.releasedAt, lang)}`} · {plugin.totalDownloads} {t.downloads}
            </p>
            <PluginManager plugins={[{ slug, name: plugin.name, version: plugin.version, installable: windowsInstaller(plugin) !== null }]}>
              <PluginDownloads plugin={plugin} lang={lang} hint={false} />
            </PluginManager>
            {plugin.notes.length > 0 && (
              <details className="border-t border-[var(--border-color)] pt-4 text-sm">
                <summary className="cursor-pointer font-semibold">{t.whatsNew.replace("{version}", plugin.version)}</summary>
                {/* The release notes are written once, in English. */}
                <ul lang="en" className="mt-2 list-disc space-y-1 pl-5">
                  {plugin.notes.map((note, i) => (
                    <li key={i}>{note}</li>
                  ))}
                </ul>
              </details>
            )}
          </div>
          <div className="flex flex-col gap-4">
            <h3 className="text-xl font-bold">{t.start}</h3>
            <ol className="list-decimal space-y-3 pl-6 marker:font-bold">
              {steps.map((step) => (
                <li key={step} className="pl-2">{step}</li>
              ))}
            </ol>
          </div>
        </div>
      </SplitSection>

      {others.length > 0 && (
        <SplitSection id="others" title={messages[lang].projectPage.more}>
          <PluginTiles plugins={others} lang={lang} />
        </SplitSection>
      )}
    </article>
  );
}
