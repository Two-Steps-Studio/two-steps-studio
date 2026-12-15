import { artSrc, hasColor } from "@/lib/art";

// One sprite in the 100x100 box the line-art walkers use (walkers.svg,
// viewBox -50 -90 100 100, feet at y 0). When kenic has painted the
// matching sheet (public/art/color/sprite-<name>.png, see
// do-pomalowania/README.md) it shows one of that sheet's four faces;
// otherwise the line art (one face only).
//
// The sheet templates (public/art/lineart/sprite-*.svg) are 600x190 with
// four faces centred at x 80/220/360/500, feet at y 170, drawn at 1.3x the
// walker's scale - so the walker box is 130x130 sheet units from y 53.
// The box reaches 13 units further right (still short of the next face at
// ~165) because Studio's brush sticks out past it and was cut off.
const SHEET: Record<string, string> = {
  plain: "sprite-base",
  studio: "sprite-studio",
  games: "sprite-games",
  records: "sprite-records",
  dev: "sprite-dev",
  films: "sprite-films",
};
const FACE_X = [80, 220, 360, 500];
const EXTRA_RIGHT = 13;

/** Faces on a painted sheet, left to right. */
export const FACE = { happy: 0, surprised: 1, bliss: 2, sad: 3 } as const;

/** viewBox showing one face of a painted sheet (city-life.ts swaps it live). */
export const faceViewBox = (face: number) => `${FACE_X[face] - 65} 53 ${130 + EXTRA_RIGHT} 130`;

export function WalkerArt({ look, x, y, size, face = 0 }: { look: string; x: number; y: number; size: number; face?: number }) {
  const sheet = SHEET[look];
  if (sheet && hasColor(sheet)) {
    return (
      <svg
        x={x}
        y={y}
        width={(size * (130 + EXTRA_RIGHT)) / 130}
        height={size}
        viewBox={faceViewBox(face)}
        data-face
      >
        <image href={artSrc(sheet)} width={600} height={190} />
      </svg>
    );
  }
  return <use href={`/art/lineart/walkers.svg#walker-${look}`} x={x} y={y} width={size} height={size} />;
}
