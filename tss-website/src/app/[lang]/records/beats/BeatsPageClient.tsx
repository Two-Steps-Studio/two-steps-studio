"use client";

import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { useLanguage } from "@/hooks/use-translation";
import { pillClass } from "@/lib/pill";
import type { Beat, BeatPackage, BeatTier } from "@/lib/beats";
import { SectionTitle } from "@/components/doodles/SectionTitle";
import { SectionHero } from "@/components/projects/SectionHero";
import { IslandSubnav } from "@/components/projects/IslandSubnav";
import { IslandEmpty } from "@/components/projects/IslandEmpty";
import { BeatCard, FeatureList } from "./BeatCard";
import { UpcomingBeats } from "./UpcomingBeats";

const hasRecording = (beat: Beat) => !!(beat.audio_url || beat.preview_url);

const TIERS: BeatTier[] = ["free", "basic", "premium", "unlimited", "exclusive"];

export default function BeatsPageClient({ initialBeats }: { initialBeats: Beat[] }) {
  const { t } = useLanguage();
  const searchParams = useSearchParams();

  const TIER_CONFIG: Record<BeatTier, { label: string; description: string }> = {
    free: { label: "Free", description: t.recordsBeats.tierDescFree },
    basic: { label: "Basic", description: t.recordsBeats.tierDescBasic },
    premium: { label: "Premium", description: t.recordsBeats.tierDescPremium },
    unlimited: { label: "Unlimited", description: t.recordsBeats.tierDescUnlimited },
    exclusive: { label: "Exclusive", description: t.recordsBeats.tierDescExclusive },
  };

  const DEFAULT_PACKAGES: Record<BeatTier, string[]> = {
    free: [t.recordsBeats.featFreeNonCommercial, t.recordsBeats.featFreeStreamOnly, t.recordsBeats.featFreeNoDistribution],
    basic: [t.recordsBeats.featCommercial, t.recordsBeats.featUpTo100k, t.recordsBeats.featOneProject],
    premium: [t.recordsBeats.featCommercial, t.recordsBeats.featUpTo500k, t.recordsBeats.featThreeProjects, t.recordsBeats.featWav],
    unlimited: [t.recordsBeats.featCommercial, t.recordsBeats.featUnlimitedStreams, t.recordsBeats.featUnlimitedProjects, t.recordsBeats.featWavStems],
    exclusive: [t.recordsBeats.featFullCopyright, t.recordsBeats.featRemovedFromStore, t.recordsBeats.featAllFormats, t.recordsBeats.featPrioritySupport],
  };

  // A beat can be published before its recording: nothing to play, download
  // or license yet, so it is announced instead of sold.
  const beats = initialBeats.filter(hasRecording);
  const upcoming = initialBeats.filter((beat) => !hasRecording(beat));
  // A licence every beat has would filter nothing.
  const filterTiers = TIERS.filter((tier) => {
    const count = beats.filter((beat) => beat.packages.some((p) => p.tier === tier)).length;
    return count > 0 && count < beats.length;
  });
  const [selectedTier, setSelectedTier] = useState<BeatTier | "all">("all");
  const [playingId, setPlayingId] = useState<string | null>(null);
  // One checkout at a time: a second click opened a second Stripe session.
  const [buying, setBuying] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement>(null);

  useEffect(() => {
    // Sprawdź czy użytkownik wrócił po płatności
    if (searchParams.get("success")) {
      toast.success(t.recordsBeats.paymentSuccess);
    }
    if (searchParams.get("canceled")) {
      toast.error(t.recordsBeats.paymentCanceled);
    }
  }, []);

  const handleBuy = async (beat: Beat, pkg: BeatPackage) => {
    if (pkg.tier === "free") {
      const downloadUrl = beat.audio_url || beat.preview_url;
      if (!downloadUrl) {
        toast.error(t.recordsBeats.noPreviewAvailable);
        return;
      }
      toast.info(t.recordsBeats.downloadingFree);
      const link = document.createElement("a");
      link.href = downloadUrl;
      link.download = `${beat.title}.mp3`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      return;
    }

    if (buying) return;
    setBuying(`${beat.id}:${pkg.tier}`);
    try {
      const res = await fetch("/api/stripe/create-checkout-session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          beatId: beat.id,
          tier: pkg.tier,
        }),
      });

      const data = await res.json();

      if (data.url) {
        // Stays busy until the browser has left for Stripe.
        window.location.assign(data.url);
        return;
      }
      if (data.code === "sold") {
        toast.error(t.recordsBeats.soldOut);
      } else {
        toast.error(t.recordsBeats.checkoutError);
      }
    } catch (error) {
      console.error("Błąd płatności:", error);
      toast.error(t.recordsBeats.paymentError);
    }
    setBuying(null);
  };

  const handlePlay = (beat: Beat) => {
    const audio = audioRef.current;
    if (!audio) return;

    if (playingId === beat.id) {
      audio.pause();
      setPlayingId(null);
      return;
    }

    const src = beat.preview_url || beat.audio_url;
    if (!src) {
      toast.error(t.recordsBeats.noPreviewAvailable);
      return;
    }

    audio.src = src;
    audio.play().catch(() => toast.error(t.recordsBeats.noPreviewAvailable));
    setPlayingId(beat.id);
  };

  const filteredBeats = selectedTier === "all"
    ? beats
    : beats.filter((beat) => beat.packages.some((p) => p.tier === selectedTier));

  return (
      <div className="container mx-auto max-w-7xl">
        <audio ref={audioRef} onEnded={() => setPlayingId(null)} className="hidden" />
        <SectionHero island="records" islandName={t.islandPage.records.title} title={t.recordsPage.navBeats} className="mb-10" />

      <IslandSubnav island="records" className="mb-10" />

      {/* Filtry tierów */}
      {filterTiers.length > 0 && (
      <div role="group" aria-label={t.recordsBeats.filterLabel} className="mb-8 flex flex-wrap gap-2">
        {(["all", ...filterTiers] as const).map((tier) => (
          <button
            key={tier}
            type="button"
            aria-pressed={selectedTier === tier}
            onClick={() => setSelectedTier(tier)}
            className={pillClass(selectedTier === tier)}
          >
            {tier === "all" ? t.recordsBeats.allTiers : TIER_CONFIG[tier].label}
          </button>
        ))}
      </div>
      )}

      {/* Lista beatów */}
      {initialBeats.length === 0 ? (
        <IslandEmpty
          island="records"
          title={t.recordsBeats.emptyTitle}
          hint={t.recordsBeats.emptyNone}
        />
      ) : (
        <div className="flex flex-col gap-4">
          {filteredBeats.map((beat) => (
            <BeatCard
              key={beat.id}
              beat={beat}
              tierLabel={(tier) => TIER_CONFIG[tier].label}
              initialTier={selectedTier === "all" ? undefined : selectedTier}
              playing={playingId === beat.id}
              onPlay={() => handlePlay(beat)}
              buying={buying}
              onBuy={(pkg) => handleBuy(beat, pkg)}
            />
          ))}
        </div>
      )}

      {upcoming.length > 0 && <UpcomingBeats beats={upcoming} className={beats.length > 0 ? "mt-20" : undefined} />}

      {/* Info o tierach */}
      {beats.length > 0 && (
      <section className="mt-20 flex flex-col gap-8">
        <SectionTitle>{t.recordsBeats.licenseInfoTitle}</SectionTitle>
        <div className="grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-5">
          {TIERS.map((tier) => (
            <div key={tier} className="border-t-4 border-records-art pt-4">
              <h3 className="text-xl">{TIER_CONFIG[tier].label}</h3>
              <p className="mb-4 mt-1 text-sm text-[var(--text-muted)]">{TIER_CONFIG[tier].description}</p>
              <FeatureList features={DEFAULT_PACKAGES[tier]} />
            </div>
          ))}
        </div>
      </section>
      )}
    </div>
  );
}
