"use client";

import { Pause, Play, SkipBack, SkipForward, Volume2, VolumeX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Slider } from "@/components/ui/slider";
import { useAudioPlayer } from "@/hooks/useAudioPlayer";
import { useLanguage } from "@/hooks/use-translation";

/** The player on a track's and an episode's page. Published entries may have
 *  no file yet; those say so instead of showing controls that do nothing. */
export function AudioPlayer({ src, durationSeconds }: { src?: string | null; durationSeconds?: number | null }) {
  const { t } = useLanguage();
  const tp = t.audioPlayer;
  const {
    audioRef,
    isPlaying,
    setIsPlaying,
    currentTime,
    duration,
    volume,
    handleLoadedMetadata,
    handlePlayPause,
    handleTimeUpdate,
    handleSeek,
    handleVolumeChange,
    handleSkip,
    formatTime,
  } = useAudioPlayer(durationSeconds);

  if (!src) {
    return (
      <Card className="border border-[var(--border-color)] rounded-2xl">
        <CardContent className="flex flex-col items-center gap-3 py-8 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[var(--surface)]">
            <VolumeX size={26} className="text-[var(--text-muted)]" aria-hidden="true" />
          </div>
          <p className="text-sm font-semibold">{tp.noAudio}</p>
          <p className="text-sm text-[var(--text-muted)]">{tp.noAudioDesc}</p>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="border border-[var(--border-color)] rounded-2xl">
      <CardContent className="space-y-4">
        <audio
          ref={audioRef}
          src={src}
          preload="metadata"
          onLoadedMetadata={handleLoadedMetadata}
          onTimeUpdate={handleTimeUpdate}
          onEnded={() => setIsPlaying(false)}
          onPlay={() => setIsPlaying(true)}
          onPause={() => setIsPlaying(false)}
        />
        <div className="space-y-2">
          <Slider
            aria-label={tp.position}
            value={[currentTime]}
            max={duration}
            step={0.1}
            onValueChange={handleSeek}
            className="cursor-pointer"
          />
          <div className="flex justify-between text-xs tabular-nums text-[var(--text-muted)]">
            <span>{formatTime(currentTime)}</span>
            <span>{duration ? formatTime(duration) : "--:--"}</span>
          </div>
        </div>

        <div className="flex items-center justify-center gap-4">
          <Button variant="ghost" size="icon" aria-label={tp.back} onClick={() => handleSkip(-10)}>
            <SkipBack size={24} />
          </Button>
          <Button
            size="icon"
            aria-label={isPlaying ? tp.pause : tp.play}
            onClick={handlePlayPause}
            className="h-16 w-16 rounded-full bg-[var(--color-records)] text-on-accent hover:bg-[var(--color-records)]/90"
          >
            {isPlaying ? <Pause size={28} /> : <Play size={28} className="ml-1" />}
          </Button>
          <Button variant="ghost" size="icon" aria-label={tp.forward} onClick={() => handleSkip(10)}>
            <SkipForward size={24} />
          </Button>
        </div>

        <div className="flex items-center justify-center gap-3">
          <Volume2 size={18} className="text-[var(--text-muted)]" aria-hidden="true" />
          <Slider
            aria-label={tp.volume}
            value={[volume]}
            max={100}
            step={1}
            onValueChange={handleVolumeChange}
            className="w-32 cursor-pointer"
          />
        </div>
      </CardContent>
    </Card>
  );
}
