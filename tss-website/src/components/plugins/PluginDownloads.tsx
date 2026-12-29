import { Download } from "lucide-react";
import { isInstaller, type AudioPlugin, type PluginOs } from "@/lib/audio-plugins";
import { formatBytes } from "@/lib/desktop-release";
import type { Locale } from "@/lib/i18n";
import { messages } from "@/locales";
import { PluginControls } from "./PluginManager";

const OS_ORDER: PluginOs[] = ["windows", "macos", "linux", "other"];

/** "Instalator", "ZIP": the full name is cut off on a phone right where the
 *  two files differ. Files we do not know keep their name. */
function fileLabel(filename: string, installer: string): string {
  if (isInstaller(filename)) return installer;
  return /\.zip$/i.test(filename) ? "ZIP" : filename;
}

/** The files of a plugin. In the desktop app on Windows: install, update and
 *  remove instead. Needs a PluginManager around it. */
export function PluginDownloads({ plugin, lang, hint = true }: { plugin: AudioPlugin; lang: Locale; hint?: boolean }) {
  const t = messages[lang].recordsPlugins;
  const windowsFiles = plugin.downloads.filter((d) => d.os === "windows");
  const hasSetup = windowsFiles.some((d) => isInstaller(d.filename));

  return (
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
      {hint && windowsFiles.length > 0 && (
        <p className="text-sm text-[var(--text-muted)]">{hasSetup ? t.setupWindows : t.installWindows}</p>
      )}
    </PluginControls>
  );
}
