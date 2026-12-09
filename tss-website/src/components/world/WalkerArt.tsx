import { artSrc, hasColor } from "@/lib/art";

// One sprite in the 100x100 box the line-art walkers use (walkers.svg,
// viewBox -50 -90 100 100, feet at y 0). When kenic has painted the
// matching sheet (public/art/color/sprite-<name>.png, see
// do-pomalowania/README.md) it shows the first face from that sheet;
// otherwise the line art.
//
// The sheet templates (public/art/lineart/sprite-*.svg) are 600x190 with
// four faces centred at x 80/220/360/500, feet at y 170, drawn at 1.3x the
// walker's scale - so the walker box is 130x130 sheet units from y 53.
const SHEET: Record<string, string> = {
  plain: "sprite-base",
  studio: "sprite-studio",
  games: "sprite-games",
  records: "sprite-records",
  dev: "sprite-dev",
};
const FACE_X = [80, 220, 360, 500];

export function WalkerArt({ look, x, y, size }: { look: string; x: number; y: number; size: number }) {
  const sheet = SHEET[look];
  if (sheet && hasColor(sheet)) {
    return (
      <svg x={x} y={y} width={size} height={size} viewBox={`${FACE_X[0] - 65} 53 130 130`}>
        <image href={artSrc(sheet)} width={600} height={190} />
      </svg>
    );
  }
  return <use href={`/art/lineart/walkers.svg#walker-${look}`} x={x} y={y} width={size} height={size} />;
}
