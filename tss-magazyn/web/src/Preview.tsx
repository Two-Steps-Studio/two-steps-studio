// The big preview in the details: whatever the file is.
import { Grid3x3, Maximize, Pause, Play, RotateCcw, Triangle } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { AssetDetail } from "../../shared/api.ts";
import { PREVIEW_TYPES, VIEWABLE_MODELS } from "../../shared/catalog.ts";
import { fileUrl, isAbort } from "./api.ts";
import { usePlayer } from "./context.ts";
import { Cover, isAudio } from "./Items.tsx";
import { IconButton, Waveform } from "./ui.tsx";
import type { Stage } from "./viewer.ts";
import { t } from "./lang.ts";

export function Preview({ asset }: { asset: AssetDetail }) {
  const { file } = asset;
  const [zoom, setZoom] = useState(false);
  const [failed, setFailed] = useState(false);
  if (isAudio(asset)) return <Listen asset={asset} />;
  if (asset.kind === "model" && VIEWABLE_MODELS.includes(file.ext)) return <Model3D key={file.id} asset={asset} />;
  if (asset.kind === "video" && PREVIEW_TYPES[file.ext]?.startsWith("video/") && !failed) {
    return <video className="preview" key={file.id} src={fileUrl(file)} controls preload="metadata" onError={() => setFailed(true)} />;
  }
  if (asset.kind === "font" && PREVIEW_TYPES[file.ext]?.startsWith("font/")) return <Specimen key={file.id} asset={asset} />;
  if (asset.kind === "image" && PREVIEW_TYPES[file.ext]?.startsWith("image/") && !failed) {
    return (
      <div className={zoom ? "preview picture zoom" : "preview picture"} onKeyDown={(e) => { if (zoom && e.key === "Escape") { e.stopPropagation(); setZoom(false); } }}>
        <img src={fileUrl(file)} alt={asset.title} onError={() => setFailed(true)} onClick={() => setZoom(!zoom)} />
        <IconButton label={zoom ? t("Zmniejsz", "Shrink") : t("Na cały ekran", "Full screen")} icon={Maximize} onClick={() => setZoom(!zoom)} />
      </div>
    );
  }
  return <div className="preview still"><Cover asset={asset} /></div>;
}

function Listen({ asset }: { asset: AssetDetail }) {
  const { current, playing, progress, play, toggle } = usePlayer();
  const mine = current?.file.id === asset.file.id;
  return (
    <div className="preview listen">
      <Waveform peaks={asset.file.info.peaks ?? []} bars={100} progress={mine ? progress : 0} onSeek={(at) => play(asset, at)} />
      <button type="button" className="play" aria-label={mine && playing ? t("Pauza", "Pause") : t("Odtwarzaj", "Play")} onClick={() => toggle(asset)}>
        {mine && playing ? <Pause size={22} aria-hidden /> : <Play size={22} aria-hidden />}
      </button>
    </div>
  );
}

function Model3D({ asset }: { asset: AssetDetail }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const stage = useRef<Stage>(null);
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const [wireframe, setWireframe] = useState(false);
  const [grid, setGrid] = useState(false);
  const { file } = asset;

  useEffect(() => {
    const abort = new AbortController();
    (async () => {
      const [viewer, res] = await Promise.all([import("./viewer.ts"), fetch(fileUrl(file), { signal: abort.signal })]);
      if (!res.ok) throw new Error(String(res.status));
      const model = await viewer.loadModel(await res.arrayBuffer(), file.ext);
      if (abort.signal.aborted) return;
      stage.current = viewer.createStage(canvas.current!, model, true);
      setState("ready");
    })().catch((error: unknown) => {
      if (isAbort(error) || abort.signal.aborted) return;
      console.error("[model]", error);
      setState("failed");
    });
    return () => { abort.abort(); stage.current?.dispose(); stage.current = null; };
    // A new version is a new file.id, which mounts this again (key).
  }, [file.id, file.ext]);

  if (state === "failed") return <div className="preview still"><Cover asset={asset} /></div>;
  return (
    <div className="preview model" data-state={state}>
      {state === "loading" && <Cover asset={asset} />}
      <canvas ref={canvas} aria-label={t(`Model ${asset.title}, obracaj myszą`, `Model ${asset.title}, drag to turn it`)} />
      {state === "ready" && (
        <div className="model-tools">
          <IconButton label={t("Siatka modelu", "Wireframe")} icon={Triangle} active={wireframe} onClick={() => { stage.current?.setWireframe(!wireframe); setWireframe(!wireframe); }} />
          <IconButton label={t("Podłoga", "Floor grid")} icon={Grid3x3} active={grid} onClick={() => { stage.current?.setGrid(!grid); setGrid(!grid); }} />
          <IconButton label={t("Widok od nowa", "Reset view")} icon={RotateCcw} onClick={() => stage.current?.reset()} />
        </div>
      )}
    </div>
  );
}

function Specimen({ asset }: { asset: AssetDetail }) {
  const family = `asset-${asset.file.id}`;
  const [text, setText] = useState(t("Zażółć gęślą jaźń 0123456789", "The quick brown fox 0123456789 ąćęłńóśźż"));
  const sample = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const face = new FontFace(family, `url("${fileUrl(asset.file)}")`);
    document.fonts.add(face);
    sample.current!.style.fontFamily = `"${family}"`;
    face.load().catch(() => {}); // a broken font shows the text in ours
    return () => { document.fonts.delete(face); };
  }, [family, asset.file]);
  return <textarea ref={sample} className="preview specimen" value={text} aria-label={t("Wypróbuj czcionkę", "Try the font")} spellCheck={false} onChange={(e) => setText(e.target.value)} />;
}
