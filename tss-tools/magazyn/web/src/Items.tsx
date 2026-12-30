import { Heart, Pause, Play } from "lucide-react";
import type { DragEvent, MouseEvent } from "react";
import type { AssetCard } from "../../shared/api.ts";
import { KINDS } from "../../shared/catalog.ts";
import { api, downloadUrl, thumbUrl } from "./api.ts";
import { useApp, usePlayer } from "./context.ts";
import { startNativeDrag } from "./desktop.ts";
import { headline, size } from "./format.ts";
import { IconButton, KIND_ICON, UsageMark, Waveform } from "./ui.tsx";
import { say, t } from "./lang.ts";

export const isAudio = (asset: AssetCard) => asset.kind === "sound" || asset.kind === "music";
export const ASSET_DRAG = "application/x-magazyn";

interface ItemProps {
  asset: AssetCard;
  open: boolean;
  selected: boolean;
  /** Something is selected, so every item shows its box. */
  selecting: boolean;
  /** What a drag of this item carries: the selection when it is part of it. */
  dragged(asset: AssetCard): AssetCard[];
  onOpen(asset: AssetCard): void;
  onSelect(asset: AssetCard, range: boolean): void;
}

function useItem({ asset, dragged, onOpen, onSelect }: ItemProps) {
  const { act } = useApp();
  return {
    draggable: true,
    onDragStart: (e: DragEvent) => {
      const list = dragged(asset);
      if (startNativeDrag(list)) return e.preventDefault();
      e.dataTransfer.effectAllowed = "copy";
      e.dataTransfer.setData(ASSET_DRAG, JSON.stringify(list.map((a) => a.id)));
      // Chrome and Edge turn this into a real file in a folder or on the desktop.
      const { file } = asset;
      e.dataTransfer.setData("DownloadURL", `application/octet-stream:${file.name.replace(/:/g, "_")}:${location.origin}${downloadUrl(file)}`);
    },
    onClick: (e: MouseEvent) => (e.ctrlKey || e.metaKey || e.shiftKey ? onSelect(asset, e.shiftKey) : onOpen(asset)),
    like: (e: MouseEvent) => {
      e.stopPropagation();
      void act(() => api(`/api/assets/${asset.id}/favorite`, { method: asset.favorite ? "DELETE" : "PUT" }));
    },
  };
}

function Picker({ asset, selected, onSelect }: ItemProps) {
  return (
    <input type="checkbox" className="picker" checked={selected} aria-label={t(`Zaznacz ${asset.title}`, `Select ${asset.title}`)} onChange={() => {}}
      onClick={(e) => { e.stopPropagation(); onSelect(asset, e.shiftKey); }} />
  );
}

function PlayButton({ asset }: { asset: AssetCard }) {
  const { current, playing, toggle } = usePlayer();
  const on = playing && current?.file.id === asset.file.id;
  return (
    <button type="button" className="play" aria-label={on ? t("Pauza", "Pause") : t(`Odtwórz ${asset.title}`, `Play ${asset.title}`)} onClick={(e) => { e.stopPropagation(); toggle(asset); }}>
      {on ? <Pause size={18} aria-hidden /> : <Play size={18} aria-hidden />}
    </button>
  );
}

function Wave({ asset, bars }: { asset: AssetCard; bars: number }) {
  const { current, progress, play } = usePlayer();
  const mine = current?.file.id === asset.file.id;
  return <Waveform peaks={asset.file.info.peaks ?? []} bars={bars} progress={mine ? progress : 0} onSeek={(at) => play(asset, at)} />;
}

export function Cover({ asset }: { asset: AssetCard }) {
  const Icon = KIND_ICON[asset.kind];
  if (asset.file.thumb) return <img src={thumbUrl(asset.file)} alt="" loading="lazy" decoding="async" draggable={false} />;
  return <span className="no-cover"><Icon size={34} aria-hidden /><b>{asset.file.ext || t("plik", "file")}</b></span>;
}

export function Card(props: ItemProps) {
  const { asset, open, selected, selecting } = props;
  const { like, ...events } = useItem(props);
  return (
    <article className="card" data-kind={asset.kind} data-open={open} data-selected={selected} data-selecting={selecting} data-id={asset.id} {...events}>
      <div className="cover">
        {isAudio(asset) ? <><Wave asset={asset} bars={48} /><PlayButton asset={asset} /></> : <Cover asset={asset} />}
        <Picker {...props} />
        <IconButton label={asset.favorite ? t("Usuń z ulubionych", "Remove from favourites") : t("Do ulubionych", "Add to favourites")} icon={Heart} active={asset.favorite} className="heart" onClick={like} />
        <span className="fact">{headline(asset.file.info) || asset.file.ext.toUpperCase()}</span>
      </div>
      <div className="card-text">
        <h3><button type="button" onClick={(e) => { e.stopPropagation(); props.onOpen(asset); }}>{asset.title}</button></h3>
        <p><span>{asset.author || say(KINDS[asset.kind].label)}</span><UsageMark license={asset.license} /></p>
      </div>
    </article>
  );
}

export function Row(props: ItemProps) {
  const { asset, open, selected, selecting } = props;
  const { like, ...events } = useItem(props);
  return (
    <article className="line" data-kind={asset.kind} data-open={open} data-selected={selected} data-selecting={selecting} data-id={asset.id} {...events}>
      <Picker {...props} />
      {isAudio(asset) ? <PlayButton asset={asset} /> : <div className="line-cover"><Cover asset={asset} /></div>}
      <div className="line-text">
        <h3><button type="button" onClick={(e) => { e.stopPropagation(); props.onOpen(asset); }}>{asset.title}</button></h3>
        <p>{asset.author || asset.file.name}</p>
      </div>
      <div className="line-wave">{isAudio(asset) ? <Wave asset={asset} bars={90} /> : <span className="line-tags">{asset.tags.slice(0, 4).join(", ")}</span>}</div>
      <span className="line-fact">{headline(asset.file.info)}</span>
      <span className="line-fact">{asset.file.ext.toUpperCase()}</span>
      <span className="line-fact">{size(asset.file.size)}</span>
      <UsageMark license={asset.license} />
      <IconButton label={asset.favorite ? t("Usuń z ulubionych", "Remove from favourites") : t("Do ulubionych", "Add to favourites")} icon={Heart} active={asset.favorite} className="heart" onClick={like} />
    </article>
  );
}
