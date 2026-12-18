"use client";

import { useCallback, useRef, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { ZoomIn } from "lucide-react";
import { useLanguage } from "@/hooks/use-translation";

// Square capture, circular preview mask (avatars render as circles
// everywhere in the app anyway) - drag to pan, slider to zoom, no external
// cropping library needed.
const VIEWPORT = 280; // CSS px, square
const OUTPUT = 512; // exported image size, px

interface AvatarCropperProps {
  file: File | null;
  onCancel: () => void;
  onCropped: (blob: Blob) => void;
}

// Apple's rubber-band resistance curve (used for scroll/drag boundaries) -
// the further past the bound, the less the element follows, instead of
// stopping dead. See handleConfirm below for why the final crop math still
// only ever uses the clamped (never-overshot) pan value.
function rubberband(overshoot: number, dimension: number, constant = 0.55) {
  return (overshoot * dimension * constant) / (dimension + constant * Math.abs(overshoot));
}

type Size = { w: number; h: number };
type Point = { x: number; y: number };

// How far the image may be panned from center before an edge would show.
function maxPanFor(natural: Size, zoom: number): Point {
  const baseScale = natural.w && natural.h ? Math.max(VIEWPORT / natural.w, VIEWPORT / natural.h) : 1;
  const displayScale = baseScale * zoom;
  return {
    x: Math.max(0, (natural.w * displayScale - VIEWPORT) / 2),
    y: Math.max(0, (natural.h * displayScale - VIEWPORT) / 2),
  };
}

function clampToMax(p: Point, max: Point): Point {
  return {
    x: Math.min(max.x, Math.max(-max.x, p.x)),
    y: Math.min(max.y, Math.max(-max.y, p.y)),
  };
}

export default function AvatarCropper({ file, onCancel, onCropped }: AvatarCropperProps) {
  const { t } = useLanguage();
  const [natural, setNatural] = useState<Size>({ w: 0, h: 0 });
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState<Point>({ x: 0, y: 0 });
  const [isSettling, setIsSettling] = useState(false);
  const imgRef = useRef<HTMLImageElement>(null);
  const dragRef = useRef<{ startX: number; startY: number; startPanX: number; startPanY: number } | null>(null);

  // A new file starts uncropped: reset zoom/pan while rendering instead of
  // from an effect, so the new image never shows with the old crop.
  const [prevFile, setPrevFile] = useState(file);
  if (file !== prevFile) {
    setPrevFile(file);
    if (file) {
      setZoom(1);
      setPan({ x: 0, y: 0 });
    }
  }

  // The object URL is created and revoked with the <img> element that shows
  // it (a ref callback with cleanup, re-run only when the file changes), so
  // it never has to pass through state.
  const attachImage = useCallback(
    (img: HTMLImageElement | null) => {
      imgRef.current = img;
      if (!img || !file) return;
      const url = URL.createObjectURL(file);
      img.src = url;
      return () => {
        imgRef.current = null;
        URL.revokeObjectURL(url);
      };
    },
    [file],
  );

  const baseScale = natural.w && natural.h ? Math.max(VIEWPORT / natural.w, VIEWPORT / natural.h) : 1;
  const displayScale = baseScale * zoom;
  const displayedW = natural.w * displayScale;
  const displayedH = natural.h * displayScale;
  const { x: maxPanX, y: maxPanY } = maxPanFor(natural, zoom);

  const clampPan = (p: Point) => clampToMax(p, { x: maxPanX, y: maxPanY });

  // While actively dragging, resist past the edge instead of stopping dead
  // (rubber-banding) - only the release snap-back below ever hard-clamps.
  const resistPan = (p: { x: number; y: number }) => ({
    x: Math.abs(p.x) <= maxPanX ? p.x : Math.sign(p.x) * (maxPanX + rubberband(Math.abs(p.x) - maxPanX, VIEWPORT)),
    y: Math.abs(p.y) <= maxPanY ? p.y : Math.sign(p.y) * (maxPanY + rubberband(Math.abs(p.y) - maxPanY, VIEWPORT)),
  });

  // Re-clamp whenever zoom or the image size shrinks the allowed pan range
  // (e.g. zooming back out toward 1x after having dragged near an edge at
  // higher zoom) - in the handlers that change them, against the new range.
  const changeZoom = (nextZoom: number) => {
    setZoom(nextZoom);
    setPan((p) => clampToMax(p, maxPanFor(natural, nextZoom)));
  };
  const onImageLoad = (e: React.SyntheticEvent<HTMLImageElement>) => {
    const nextNatural = { w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight };
    setNatural(nextNatural);
    setPan((p) => clampToMax(p, maxPanFor(nextNatural, zoom)));
  };

  const onPointerDown = (e: React.PointerEvent) => {
    dragRef.current = { startX: e.clientX, startY: e.clientY, startPanX: pan.x, startPanY: pan.y };
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: React.PointerEvent) => {
    if (!dragRef.current) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    setPan(resistPan({ x: dragRef.current.startPanX + dx, y: dragRef.current.startPanY + dy }));
  };
  const onPointerUp = () => {
    if (!dragRef.current) return;
    dragRef.current = null;
    // Snap back into bounds now that the drag has ended - the transition
    // class on the image (below) animates this settle instead of jumping.
    setIsSettling(true);
    setPan((p) => clampPan(p));
  };

  const handleConfirm = () => {
    const img = imgRef.current;
    if (!img || !natural.w) return;

    const imgTopLeftX = VIEWPORT / 2 + pan.x - displayedW / 2;
    const imgTopLeftY = VIEWPORT / 2 + pan.y - displayedH / 2;
    const sx = -imgTopLeftX / displayScale;
    const sy = -imgTopLeftY / displayScale;
    const sSize = VIEWPORT / displayScale;

    const canvas = document.createElement("canvas");
    canvas.width = OUTPUT;
    canvas.height = OUTPUT;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(img, sx, sy, sSize, sSize, 0, 0, OUTPUT, OUTPUT);
    canvas.toBlob((blob) => {
      if (blob) onCropped(blob);
    }, "image/jpeg", 0.92);
  };

  return (
    <Dialog open={!!file} onOpenChange={(open) => !open && onCancel()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">{t.profileForm.cropTitle}</DialogTitle>
        </DialogHeader>

        {file && (
          <div className="flex flex-col items-center gap-4">
            <div
              className="relative rounded-full overflow-hidden touch-none select-none cursor-grab active:cursor-grabbing bg-black/20"
              style={{ width: VIEWPORT, height: VIEWPORT }}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerLeave={onPointerUp}
            >
              {/* Plain <img>: cropped via canvas from the raw element - next/image's
                  optimizer would just get in the way here. */}
              <img
                ref={attachImage}
                alt=""
                draggable={false}
                onLoad={onImageLoad}
                onTransitionEnd={() => setIsSettling(false)}
                style={{
                  position: "absolute",
                  left: "50%",
                  top: "50%",
                  width: displayedW || undefined,
                  height: displayedH || undefined,
                  transform: `translate(calc(-50% + ${pan.x}px), calc(-50% + ${pan.y}px))`,
                  maxWidth: "none",
                  transition: isSettling ? "transform 300ms var(--transition-timing)" : "none",
                }}
              />
            </div>

            <div className="flex items-center gap-3 w-full px-2">
              <ZoomIn size={16} className="text-[var(--text)] opacity-60 shrink-0" />
              <Slider value={[zoom]} onValueChange={([v]) => changeZoom(v)} min={1} max={3} step={0.01} />
            </div>
            <p className="text-xs text-[var(--text)] opacity-60 text-center">{t.profileForm.cropHint}</p>
          </div>
        )}

        <DialogFooter>
          <Button type="button" variant="outline" onClick={onCancel} className="rounded-2xl">
            {t.profileForm.cropCancel}
          </Button>
          <Button type="button" onClick={handleConfirm} className="rounded-2xl bg-[var(--color-general)] hover:bg-[var(--color-general)]/80 text-on-accent">
            {t.profileForm.cropConfirm}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
