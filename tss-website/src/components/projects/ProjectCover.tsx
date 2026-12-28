import { cn } from "@/lib/utils";
import type { Project } from "@/lib/projects";
import { WalkerArt } from "@/components/world/WalkerArt";
import { ISLAND_THEME } from "./island-theme";

// A project's picture: its cover, or a small scene drawn from its slug when it
// has none. The same project always gets the same scene, and two projects next
// to each other don't share one picture. Same ink line as the island art.

const INK = { stroke: "#2b1d32", strokeWidth: 2.5, strokeLinejoin: "round", strokeLinecap: "round" } as const;
const PAPER = "#f7f4ee";
const GRASS = "#1fbb2a";
const GRASS_DARK = "#137a2c";

// Hills as [back, front] outlines on a 320x180 stage.
const HILLS = [
  ["M-5 128 Q70 78 150 118 T325 96 V190 H-5 Z", "M-5 158 Q90 118 190 148 T325 140 V190 H-5 Z"],
  ["M-5 100 Q60 92 120 122 T325 118 V190 H-5 Z", "M-5 142 Q110 160 200 138 T325 158 V190 H-5 Z"],
  ["M-5 140 Q110 66 210 116 T325 128 V190 H-5 Z", "M-5 152 Q70 130 160 152 T325 134 V190 H-5 Z"],
];

function hash(text: string): number {
  let h = 2166136261;
  for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
}

function Tree({ x, y, s }: { x: number; y: number; s: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`} {...INK}>
      <path d="M-3 0 V-14 H3 V0 Z" fill="#8a4b22" />
      <path d="M0 -58 L13 -36 H7 L18 -12 H-18 L-7 -36 H-13 Z" fill={GRASS_DARK} />
    </g>
  );
}

// `left`: the sprite stands on the left, so tall things go right.
type SceneProps = { pick: (shift: number, n: number) => number; left: boolean };

/** Rolling hills with two trees under the sun. */
function Hills({ pick, left }: SceneProps) {
  const [back, front] = HILLS[pick(0, HILLS.length)];
  const treeX = left ? 236 : 58;
  return (
    <>
      <circle cx={left ? 224 + pick(14, 50) : 50 + pick(14, 50)} cy={42 + pick(18, 18)} r={17 + pick(21, 9)} fill={PAPER} {...INK} />
      <path d={back} fill={GRASS_DARK} {...INK} />
      <Tree x={treeX} y={134} s={1} />
      <Tree x={treeX + 30} y={144} s={0.78} />
      <path d={front} fill={GRASS} {...INK} />
    </>
  );
}

/** Peaks in the department's colour, with snow on top. */
function Peaks({ left }: SceneProps) {
  const peak = (x: number, y: number, w: number) => (
    <g {...INK}>
      <path d={`M${x - w} 190 L${x} ${y} L${x + w} 190 Z`} fill="var(--accent)" />
      <path d={`M${x} ${y} L${x + w * 0.27} ${y + (190 - y) * 0.27} L${x + w * 0.1} ${y + (190 - y) * 0.22} L${x - w * 0.02} ${y + (190 - y) * 0.32} L${x - w * 0.12} ${y + (190 - y) * 0.21} L${x - w * 0.27} ${y + (190 - y) * 0.27} Z`} fill={PAPER} />
    </g>
  );
  return (
    <g transform={left ? undefined : "matrix(-1 0 0 1 320 0)"}>
      {peak(160, 62, 96)}
      {peak(246, 26, 118)}
      <path d="M-5 150 Q90 130 180 148 T325 142 V190 H-5 Z" fill={GRASS} {...INK} />
    </g>
  );
}

/** A meadow by the sea, with a sail in the department's colour. */
function Sea({ left }: SceneProps) {
  return (
    <g transform={left ? undefined : "matrix(-1 0 0 1 320 0)"}>
      <path d="M-5 92 H325 V190 H-5 Z" fill="#3fb8e8" {...INK} />
      <g {...INK} fill="none">
        <path d="M150 122 q9 -7 18 0 t18 0 M262 138 q9 -7 18 0 t18 0 M20 112 q9 -7 18 0 t18 0" />
      </g>
      <g transform="translate(236 104)" {...INK}>
        <path d="M0 -8 V-64" />
        <path d="M4 -62 L38 -16 H4 Z" fill="var(--accent)" />
        <path d="M-4 -52 L-26 -16 H-4 Z" fill={PAPER} />
        <path d="M-34 -8 H42 L30 12 H-22 Z" fill="#8a4b22" />
      </g>
      <path d="M-5 138 Q70 128 140 148 T250 190 H-5 Z" fill={GRASS} {...INK} />
    </g>
  );
}

/** The hills at night: a crescent and a few stars. */
function Night({ pick, left }: SceneProps) {
  const [, front] = HILLS[pick(0, HILLS.length)];
  return (
    <>
      <path d="M-5 -5 H325 V190 H-5 Z" fill="#33264a" />
      <g fill={PAPER}>
        {[[30, 34, 2.4], [84, 62, 1.8], [128, 24, 2.8], [176, 54, 1.8], [214, 22, 2.2], [292, 74, 2], [58, 90, 1.6]].map(([x, y, r]) => (
          <circle key={x} cx={x} cy={y} r={r} />
        ))}
      </g>
      <path transform={`translate(${left ? 262 : 58} 46)`} d="M8 -24 A25 25 0 1 0 24 12 A20 20 0 0 1 8 -24 Z" fill="#ffcb2f" {...INK} />
      <path d="M-5 128 Q70 88 150 122 T325 104 V190 H-5 Z" fill="var(--accent)" {...INK} />
      <Tree x={left ? 262 : 48} y={138} s={0.95} />
      <path d={front} fill={GRASS_DARK} {...INK} />
    </>
  );
}

const SCENES = [Hills, Peaks, Sea, Night];

export function ProjectCover({ project, className }: { project: Pick<Project, "slug" | "island" | "cover_url">; className?: string }) {
  if (project.cover_url) {
    // Covers come from admins and creators on any https host, so a plain img:
    // next/image would need every host allow-listed.
    return <img src={project.cover_url} alt="" loading="lazy" className={cn("h-full w-full object-cover", className)} />;
  }
  const h = hash(project.slug);
  const pick = (shift: number, n: number) => (h >>> shift) % n;
  const left = pick(4, 2) === 0;
  const Scene = SCENES[pick(8, SCENES.length)];
  const size = 78 + pick(11, 22);
  const theme = ISLAND_THEME[project.island];
  return (
    <svg
      viewBox="0 0 320 180"
      preserveAspectRatio="xMidYMax slice"
      aria-hidden="true"
      className={cn("h-full w-full", theme.bg, theme.accent, className)}
    >
      <Scene pick={pick} left={left} />
      <WalkerArt look={project.island} x={left ? 62 + pick(6, 40) : 158 + pick(6, 40)} y={164 - size * 0.9} size={size} face={pick(24, 3)} />
    </svg>
  );
}
