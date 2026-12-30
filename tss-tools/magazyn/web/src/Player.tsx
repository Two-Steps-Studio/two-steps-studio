import { Pause, Play, Repeat, Volume2, X } from "lucide-react";
import { useCallback, useMemo, useRef, useState, type ReactNode } from "react";
import type { AssetCard } from "../../shared/api.ts";
import { fileUrl } from "./api.ts";
import { Player, useApp, type PlayerContext } from "./context.ts";
import { time } from "./format.ts";
import { IconButton, Waveform } from "./ui.tsx";
import { t } from "./lang.ts";

const savedVolume = () => {
  const v = Number(localStorage.getItem("volume") ?? 0.8);
  return v >= 0 && v <= 1 ? v : 0.8;
};

/** One <audio> for the whole app, so music goes on while you look around. */
export function PlayerProvider({ children }: { children: ReactNode }) {
  const { toast } = useApp();
  const audio = useRef<HTMLAudioElement>(null);
  const [current, setCurrent] = useState<AssetCard | null>(null);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [loop, setLoop] = useState(false);
  const [volume, setVolume] = useState(savedVolume);

  const play = useCallback((asset: AssetCard, from = 0) => {
    const el = audio.current!;
    const start = () => { if (from && Number.isFinite(el.duration)) el.currentTime = from * el.duration; };
    if (el.dataset.file !== asset.file.id) {
      el.dataset.file = asset.file.id;
      el.src = fileUrl(asset.file);
      el.volume = savedVolume();
      setProgress(from);
      if (from) el.addEventListener("loadedmetadata", start, { once: true });
    } else start();
    setCurrent(asset);
    el.play().catch((error: unknown) => {
      if (!(error instanceof DOMException && error.name === "AbortError")) toast(t("Przeglądarka nie potrafi odtworzyć tego pliku. Pobierz go.", "The browser cannot play this file. Download it instead."), true);
    });
  }, [toast]);

  const toggle = useCallback((asset?: AssetCard) => {
    const el = audio.current!;
    const wanted = asset ?? current;
    if (!wanted) return;
    if (el.dataset.file === wanted.file.id && !el.paused) el.pause();
    else play(wanted);
  }, [current, play]);

  const close = () => {
    const el = audio.current!;
    el.pause();
    el.removeAttribute("src");
    delete el.dataset.file;
    setCurrent(null);
  };

  const value = useMemo<PlayerContext>(() => ({ current, playing, progress, play, toggle }), [current, playing, progress, play, toggle]);
  const seconds = current?.file.info.seconds ?? 0;

  return (
    <Player value={value}>
      {children}
      <audio ref={audio} loop={loop} hidden
        onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)}
        onTimeUpdate={(e) => setProgress(e.currentTarget.currentTime / e.currentTarget.duration || 0)} />
      {current && (
        <section className="player" aria-label={t("Odtwarzacz", "Player")} data-kind={current.kind}>
          <button type="button" className="play" aria-label={playing ? t("Pauza", "Pause") : t("Odtwarzaj", "Play")} onClick={() => toggle()}>
            {playing ? <Pause size={20} aria-hidden /> : <Play size={20} aria-hidden />}
          </button>
          <div className="player-title"><b>{current.title}</b><span>{current.author}</span></div>
          <span className="player-time">{time(progress * seconds)}</span>
          <div className="player-wave">
            <Waveform peaks={current.file.info.peaks ?? []} bars={140} progress={progress} onSeek={(at) => play(current, at)} />
            <input type="range" min={0} max={1000} value={Math.round(progress * 1000)} aria-label={t("Miejsce w nagraniu", "Position")}
              onChange={(e) => play(current, Number(e.target.value) / 1000)} />
          </div>
          <span className="player-time">{time(seconds)}</span>
          <IconButton label={t("Powtarzaj", "Repeat")} icon={Repeat} active={loop} onClick={() => setLoop(!loop)} />
          <label className="volume"><Volume2 size={18} aria-hidden />
            <input type="range" min={0} max={1} step={0.01} value={volume} aria-label={t("Głośność", "Volume")}
              onChange={(e) => {
                const v = Number(e.target.value);
                setVolume(v);
                audio.current!.volume = v;
                localStorage.setItem("volume", String(v));
              }} />
          </label>
          <IconButton label={t("Zamknij odtwarzacz", "Close player")} icon={X} onClick={close} />
        </section>
      )}
    </Player>
  );
}
