"use client";

import { useState } from "react";
import { Check, Loader2, Music, Pause, Play, VolumeX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/hooks/use-translation";
import type { Beat, BeatPackage, BeatTier } from "@/lib/beats";
import { intlLocale } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export function FeatureList({ features, className }: { features: string[]; className?: string }) {
  return (
    <ul className={cn("flex flex-col gap-1.5 text-sm text-[var(--text-muted)]", className)}>
      {features.map((feature) => (
        <li key={feature} className="flex items-start gap-2">
          <Check size={16} className="mt-0.5 shrink-0 text-records-ink" aria-hidden="true" />
          {feature}
        </li>
      ))}
    </ul>
  );
}

/** One beat: play it, pick a licence, buy. Shows the picked licence only -
 *  five price boxes on every beat hid the beats themselves. */
export function BeatCard({ beat, tierLabel, initialTier, playing, onPlay, buying, onBuy }: {
  beat: Beat;
  tierLabel: (tier: BeatTier) => string;
  /** The licence the list is filtered by, picked to start with. */
  initialTier?: BeatTier;
  playing: boolean;
  onPlay: () => void;
  /** "<beat id>:<tier>" while a checkout is opening. */
  buying: string | null;
  onBuy: (pkg: BeatPackage) => void;
}) {
  const { t, language } = useLanguage();
  const tb = t.recordsBeats;
  const [picked, setPicked] = useState<BeatTier | null>(null);
  const tier = picked ?? initialTier ?? beat.packages[0]?.tier;
  const pkg = beat.packages.find((p) => p.tier === tier) ?? beat.packages[0];
  const available = beat.status === "available";
  const playable = !!(beat.preview_url || beat.audio_url);
  const price = (p: BeatPackage) => (p.price === 0 ? tb.freePriceLabel : `${p.price} ${tb.currencySuffix}`);
  const facts = [
    beat.bpm && `${beat.bpm} ${tb.bpmUnit}`,
    beat.key,
    `${tb.addedLabel}${beat.upload_date ? new Date(beat.upload_date).toLocaleDateString(intlLocale(language)) : tb.recentlyFallback}`,
  ].filter(Boolean);

  return (
    <article className={cn("glass grid gap-6 rounded-[var(--radius-card)] p-5 md:p-7 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] lg:gap-10", !available && "opacity-50 grayscale")}>
      <div className="flex items-start gap-5">
        <div className="relative size-24 shrink-0 overflow-hidden rounded-2xl bg-records-art md:size-28">
          {beat.cover_image ? (
            <img src={beat.cover_image} alt="" className="h-full w-full object-cover" />
          ) : (
            <Music className="absolute right-2 top-2 size-6 text-on-accent/50" aria-hidden="true" />
          )}
          {/* Beats can be published with no audio: say so instead of a play
              button that only answers with an error. */}
          <Button
            size="icon"
            disabled={!playable}
            onClick={onPlay}
            aria-label={playable ? `${playing ? t.audioPlayer.pause : t.audioPlayer.play}: ${beat.title}` : tb.noPreviewAvailable}
            className="absolute bottom-2 left-2 size-12 rounded-full bg-on-accent p-0 text-white hover:bg-on-accent/85"
          >
            {!playable ? <VolumeX className="size-5" /> : playing ? <Pause className="size-5" /> : <Play className="size-5" />}
          </Button>
        </div>
        <div className="flex min-w-0 flex-col gap-2">
          <h2 className="font-display break-words text-2xl leading-none md:text-3xl">{beat.title}</h2>
          <p className="text-sm tabular-nums text-[var(--text-muted)]">{facts.join(", ")}</p>
          {beat.description && <p className="text-sm">{beat.description}</p>}
        </div>
      </div>

      {pkg && (
        <div className="flex flex-col gap-5">
          <div role="group" aria-label={tb.licenseInfoTitle} className="flex flex-wrap gap-2">
            {beat.packages.map((p) => (
              <button
                key={p.tier}
                type="button"
                aria-pressed={p.tier === pkg.tier}
                onClick={() => setPicked(p.tier)}
                className={cn(
                  "rounded-xl border-2 px-3.5 py-2 text-sm font-semibold transition-colors",
                  p.tier === pkg.tier ? "border-records-ink bg-records-bg text-records-ink" : "border-[var(--border-color)] hover:border-[var(--text)]"
                )}
              >
                {tierLabel(p.tier)}
              </button>
            ))}
          </div>
          <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
            <FeatureList features={pkg.features} className="min-h-24" />
            <div className="flex shrink-0 items-center gap-5 sm:flex-col sm:items-end sm:gap-3">
              <span className="font-display text-3xl leading-none tabular-nums">{price(pkg)}</span>
              <Button
                size="lg"
                onClick={() => onBuy(pkg)}
                disabled={!available || buying !== null}
                className="bg-records-art text-on-accent hover:bg-records-art/85"
              >
                {buying === `${beat.id}:${pkg.tier}` && <Loader2 className="animate-spin" aria-hidden="true" />}
                {pkg.tier === "free" ? tb.buyFree : tb.buyPaid}
              </Button>
            </div>
          </div>
        </div>
      )}
    </article>
  );
}
