import Image from "next/image";
import { connection } from "next/server";
import { Download } from "lucide-react";
import { getAudioPlugins } from "@/lib/audio-plugins-server";
import { isInstaller, windowsInstaller, type AudioPlugin, type PluginOs } from "@/lib/audio-plugins";
import { PLUGIN_INFO } from "@/lib/plugin-info";
import { formatBytes } from "@/lib/desktop-release";
import { DEFAULT_LOCALE, isLocale, type Locale } from "@/lib/i18n";
import { messages } from "@/locales";
import { cn } from "@/lib/utils";
import { ISLAND_THEME } from "@/components/projects/island-theme";
import { InstalledSummary, PluginControls, PluginManager } from "@/components/plugins/PluginManager";
import { IslandEmpty } from "@/components/projects/IslandEmpty";
import { SectionHero } from "@/components/projects/SectionHero";
import { IslandSubnav } from "@/components/projects/IslandSubnav";

const OS_ORDER: PluginOs[] = ["windows", "macos", "linux", "other"];
const theme = ISLAND_THEME.records;

/** "Instalator", "ZIP": the full name is cut off on a phone right where the
 *  two files differ. Files we do not know keep their name. */
function fileLabel(filename: string, installer: string): string {
  if (isInstaller(filename)) return installer;
  return /\.zip$/i.test(filename) ? "ZIP" : filename;
}

function formatDate(iso: string, lang: Locale): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat(lang === "en" ? "en-GB" : "pl-PL", { dateStyle: "long" }).format(date);
}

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
  const date = formatDate(plugin.releasedAt, lang);
  const windowsFiles = plugin.downloads.filter((d) => d.os === "windows");
  const hasSetup = windowsFiles.some((d) => isInstaller(d.filename));

  return (
    <article id={plugin.slug} className="flex min-w-0 scroll-mt-24 flex-col gap-4 rounded-[var(--radius-card)] border border-[var(--border-color)] bg-[var(--card-bg)] p-6 shadow-[var(--shadow-card)]">
      {info && (
        <Image
          src={info.image}
          width={info.width}
          height={info.height}
          sizes="(min-width: 768px) 50vw, 100vw"
          alt={`${t.windowAlt} ${plugin.name}`}
          className="h-auto w-full rounded-xl "
        />
      )}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="break-words text-2xl font-bold">{plugin.name}</h2>
          <p className="text-sm text-[var(--text-muted)]">
            {t.version} {plugin.version}
            {date && ` · ${date}`} · {plugin.totalDownloads} {t.downloads}
          </p>
        </div>
        <span className={cn("rounded-full border-2 border-current px-3 py-1 text-sm font-semibold", theme.ink)}>{t.free}</span>
      </div>

      {info && <p>{info.about[lang]}</p>}

      {plugin.notes.length > 0 && (
        <details className="text-sm">
          <summary className="cursor-pointer font-semibold">{t.whatsNew.replace("{version}", plugin.version)}</summary>
          {/* The release notes are written once, in English. */}
          <ul lang="en" className="mt-2 list-disc space-y-1 pl-5">
            {plugin.notes.map((note, i) => (
              <li key={i}>{note}</li>
            ))}
          </ul>
        </details>
      )}

      {/* In the desktop app on Windows: install, update and remove instead. */}
      <div className="mt-auto flex flex-col gap-4">
        <PluginControls slug={plugin.slug}>
          <section aria-label={t.filesLabel} className="flex flex-col gap-3">
            {OS_ORDER.map((os) => {
              // Installers first: most people should take that one.
              const files = plugin.downloads
                .filter((d) => d.os === os)
                .sort((a, b) => Number(isInstaller(b.filename)) - Number(isInstaller(a.filename)));
              if (files.length === 0) return null;
              return (
                <div key={os} className="flex flex-col gap-2">
                  <h3 className="text-sm font-semibold">{t.os[os]}</h3>
                  {files.map((f) => (
                    <a
                      key={f.id}
                      href={`/api/plugins/download/${f.id}`}
                      rel="nofollow"
                      className="flex min-w-0 items-center gap-2 rounded-xl border-2 border-[var(--text)] px-4 py-3 font-semibold transition-transform hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
                    >
                      <Download className="h-5 w-5 shrink-0" aria-hidden="true" />
                      <span className="min-w-0 flex-1 truncate" title={f.filename}>{fileLabel(f.filename, t.installer)}<span className="sr-only"> {plugin.name}</span></span>
                      <span className="shrink-0 text-sm font-medium text-[var(--text-muted)]">{formatBytes(f.sizeBytes)}</span>
                    </a>
                  ))}
                </div>
              );
            })}
          </section>
          {windowsFiles.length > 0 && (
            <p className="text-sm text-[var(--text-muted)]">{hasSetup ? t.setupWindows : t.installWindows}</p>
          )}
        </PluginControls>
      </div>
    </article>
  );
}
