import Image from "next/image";
import Link from "@/components/locale-link";
import { SectionTitle } from "@/components/doodles/SectionTitle";
import type { AudioPlugin } from "@/lib/audio-plugins";
import type { Locale } from "@/lib/i18n";
import { PLUGIN_INFO } from "@/lib/plugin-info";
import { cn } from "@/lib/utils";
import { messages } from "@/locales";
import { ISLAND_THEME } from "./island-theme";

const theme = ISLAND_THEME.records;

/** The audio plugins on the Records island: they are not projects in the
 *  database, so the island looked empty next to two finished products.
 *  Discover shows them too, with a title that says what they are. */
export function IslandPlugins({ plugins, lang, title }: { plugins: AudioPlugin[]; lang: Locale; title?: string }) {
  const t = messages[lang].recordsPlugins;
  return (
    <section aria-labelledby="island-plugins" className="flex flex-col gap-8">
      <SectionTitle id="island-plugins">{title ?? t.title}</SectionTitle>
      <PluginTiles plugins={plugins} lang={lang} />
    </section>
  );
}

/** Plugins as pictures that lead to their pages. */
export function PluginTiles({ plugins, lang }: { plugins: AudioPlugin[]; lang: Locale }) {
  const t = messages[lang].recordsPlugins;
  return (
    <div className={cn("grid gap-5", plugins.length > 1 && "sm:grid-cols-2")}>
      {plugins.map((p) => {
        const info = PLUGIN_INFO[p.slug];
        return (
          <Link
            key={p.slug}
            href={`/records/plugins/${p.slug}`}
            className={cn("group glass flex flex-col overflow-hidden rounded-[var(--radius-card)] focus-visible:outline-none focus-visible:ring-2", theme.ring)}
          >
            {info && (
              <div className="aspect-[3/2] overflow-hidden">
                <Image
                  src={info.image}
                  width={info.width}
                  height={info.height}
                  sizes="(min-width: 640px) 50vw, 100vw"
                  alt=""
                  className="size-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
                />
              </div>
            )}
            <div className="flex flex-1 flex-col gap-2 p-5 md:p-7">
              <h3 className={cn("font-display text-3xl font-normal leading-none transition-colors md:text-4xl", theme.hoverInk)}>{p.name}</h3>
              {info && <p className="text-muted-foreground">{info.about[lang]}</p>}
              <p className={cn("mt-auto pt-2 text-sm font-semibold", theme.ink)}>{t.free}</p>
            </div>
          </Link>
        );
      })}
    </div>
  );
}
