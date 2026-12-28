import { ExternalLink } from "lucide-react";
import { GameInstallControls } from "@/components/Games/GameInstallControls";
import { type Locale, intlLocale } from "@/lib/i18n";
import type { GameRequirement, GameWithDetails } from "@/types/games-records";
import { messages } from "@/locales";

// Everything needed to start playing, in one narrow card next to the
// description: install, stores, version. Server-rendered; only the install
// controls run in the browser.
export function GamePlay({ game, lang }: { game: GameWithDetails; lang: Locale }) {
  const t = messages[lang].projectPage.game;
  const stores = [
    { name: "Steam", url: game.steam_url },
    { name: "itch.io", url: game.itch_url },
    { name: "Epic Games", url: game.epic_url },
  ].filter((s): s is { name: string; url: string } => !!s.url && /^https:\/\//.test(s.url));
  const info = [
    { label: t.version, value: game.version },
    { label: t.developer, value: game.developer },
    { label: t.publisher, value: game.publisher },
    {
      label: t.releaseDate,
      value: game.release_date ? new Date(game.release_date).toLocaleDateString(intlLocale(lang)) : null,
    },
  ].filter((row) => row.value);

  return (
    <section aria-labelledby="game-play" className="glass flex flex-col gap-5 rounded-[var(--radius-card)] p-6">
      <h2 id="game-play" className="text-2xl">{t.play}</h2>
      {game.id !== undefined && <GameInstallControls gameId={game.id} title={game.title} />}
      {stores.length > 0 && (
        <div className="flex flex-wrap gap-2" aria-label={t.links}>
          {stores.map((s) => (
            <a
              key={s.name}
              href={s.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-full border border-[var(--border-color)] px-4 py-2 text-sm font-semibold hover:bg-[var(--surface-hover)]"
            >
              <ExternalLink size={14} aria-hidden="true" />
              {s.name}
            </a>
          ))}
        </div>
      )}
      {info.length > 0 && (
        <dl className="divide-y divide-[var(--border-color)] border-t border-[var(--border-color)] text-sm">
          {info.map((row) => (
            <div key={row.label} className="flex justify-between gap-4 py-2.5 last:pb-0">
              <dt className="text-muted-foreground">{row.label}</dt>
              <dd className="text-right font-medium">{row.value}</dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}

// The rest a released game adds to its project page: screenshots, requirements, changelog.
export function GameSection({ game, lang }: { game: GameWithDetails; lang: Locale }) {
  const t = messages[lang].projectPage.game;
  const screenshots = [...(game.game_screenshots ?? [])].sort((a, b) => (a.position ?? 0) - (b.position ?? 0));

  return (
    <>
      {screenshots.length > 0 && (
        <section aria-labelledby="game-screens" className="flex flex-col gap-4">
          <h2 id="game-screens" className="text-2xl">{t.screenshots}</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            {screenshots.map((s) => (
              <figure key={s.id ?? s.url} className="glass overflow-hidden rounded-[var(--radius-card)]">
                <img src={s.url} alt={s.caption ?? ""} loading="lazy" className="aspect-video w-full object-cover" />
                {s.caption && <figcaption className="p-3 text-sm text-muted-foreground">{s.caption}</figcaption>}
              </figure>
            ))}
          </div>
        </section>
      )}

      {(game.game_requirements?.length ?? 0) > 0 && (
        <section aria-labelledby="game-reqs" className="flex flex-col gap-5 border-t border-[var(--border-color)] pt-8">
          <h2 id="game-reqs" className="text-2xl">{t.requirements}</h2>
          <div className="grid gap-6 md:grid-cols-2">
            {game.game_requirements!.map((req) => (
              <Requirements key={req.id ?? req.requirement_type} req={req} lang={lang} />
            ))}
          </div>
        </section>
      )}

      {game.changelog && (
        <section aria-labelledby="game-changelog" className="border-t border-[var(--border-color)] pt-8">
          <h2 id="game-changelog" className="mb-4 text-2xl">{t.changelog}</h2>
          <div className="whitespace-pre-line max-w-[42rem] leading-relaxed text-muted-foreground">{game.changelog}</div>
        </section>
      )}
    </>
  );
}

function Requirements({ req, lang }: { req: GameRequirement; lang: Locale }) {
  const t = messages[lang].projectPage.game;
  const rows = [
    [t.os, req.os],
    [t.processor, req.processor],
    [t.memory, req.memory],
    [t.graphics, req.graphics],
    [t.storage, req.storage],
  ].filter(([, v]) => v);
  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-base">{req.requirement_type === "minimum" ? t.minimum : t.recommended}</h3>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
        {rows.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-muted-foreground">{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
