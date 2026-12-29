import Image from "next/image";
import { connection } from "next/server";
import { ArrowRight } from "lucide-react";
import Link from "@/components/locale-link";
import { getAudioPlugins } from "@/lib/audio-plugins-server";
import { windowsInstaller, type AudioPlugin } from "@/lib/audio-plugins";
import { PLUGIN_INFO } from "@/lib/plugin-info";
import { formatDate } from "@/lib/journal";
import { DEFAULT_LOCALE, isLocale, type Locale } from "@/lib/i18n";
import { messages } from "@/locales";
import { cn } from "@/lib/utils";
import { ISLAND_THEME } from "@/components/projects/island-theme";
import { PluginDownloads } from "@/components/plugins/PluginDownloads";
import { InstalledSummary, PluginManager } from "@/components/plugins/PluginManager";
import { IslandEmpty } from "@/components/projects/IslandEmpty";
import { SectionHero } from "@/components/projects/SectionHero";
import { IslandSubnav } from "@/components/projects/IslandSubnav";

const theme = ISLAND_THEME.records;

export default async function PluginsPage({ params }: { params: Promise<{ lang: string }> }) {
  const raw = (await params).lang;
  const lang: Locale = isLocale(raw) ? raw : DEFAULT_LOCALE;
  const t = messages[lang].recordsPlugins;

  // Rendered per request: the build has no PLUGINS_REPO or token, so a
  // prerendered copy said "no plugins yet" after every deploy. The list from
  // GitHub is cached for 5 minutes in getAudioPlugins().
  await connection();
  let plugins: AudioPlugin[] = [];
  let failed = false;
  try {
    plugins = (await getAudioPlugins()) ?? [];
  } catch (error) {
    console.error("[plugins] list failed:", error instanceof Error ? error.message : error);
    failed = true;
  }

  return (
    <div className={cn("flex flex-col gap-10", theme.accent)}>
      <SectionHero island="records" scene="plugins" islandName={messages[lang].islandPage.records.title} title={t.title} lead={t.lead} />

      <IslandSubnav island="records" />

      {plugins.length === 0 ? (
        <IslandEmpty island="records" title={failed ? t.error : t.empty} />
      ) : (
        <PluginManager plugins={plugins.map((p) => ({ slug: p.slug, name: p.name, version: p.version, installable: windowsInstaller(p) !== null }))}>
          <InstalledSummary />
          <div className="grid gap-5 md:grid-cols-2">
            {plugins.map((p) => (
              <PluginCard key={p.slug} plugin={p} lang={lang} />
            ))}
          </div>
        </PluginManager>
      )}
    </div>
  );
}

function PluginCard({ plugin, lang }: { plugin: AudioPlugin; lang: Locale }) {
  const t = messages[lang].recordsPlugins;
  const info = PLUGIN_INFO[plugin.slug];
  const href = `/records/plugins/${plugin.slug}`;
  const date = plugin.releasedAt && formatDate(plugin.releasedAt, lang);

  return (
    <article id={plugin.slug} className="flex min-w-0 scroll-mt-24 flex-col gap-4 rounded-[var(--radius-card)] border border-[var(--border-color)] bg-[var(--card-bg)] p-6 shadow-[var(--shadow-card)]">
      {info && (
        // The title below is the same link, for the keyboard and screen readers.
        <Link href={href} tabIndex={-1} aria-hidden="true"><Image
          src={info.image}
          width={info.width}
          height={info.height}
          sizes="(min-width: 768px) 50vw, 100vw"
          alt=""
          className="h-auto w-full rounded-xl"
        /></Link>
      )}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="break-words text-2xl font-bold"><Link href={href} className="hover:underline">{plugin.name}</Link></h2>
          <p className="text-sm text-[var(--text-muted)]">
            {t.version} {plugin.version}
            {date && ` · ${date}`} · {plugin.totalDownloads} {t.downloads}
          </p>
        </div>
        <span className={cn("rounded-full border-2 border-current px-3 py-1 text-sm font-semibold", theme.ink)}>{t.free}</span>
      </div>

      {info && <p>{info.about[lang]}</p>}

      <Link href={href} className={cn("inline-flex w-fit items-center gap-2 font-semibold hover:underline", theme.ink)}>
        {t.more}<span className="sr-only">: {plugin.name}</span>
        <ArrowRight size={18} aria-hidden="true" />
      </Link>

      <div className="mt-auto flex flex-col gap-4">
        <PluginDownloads plugin={plugin} lang={lang} />
      </div>
    </article>
  );
}
