import { cn } from "@/lib/utils";
import type { Project } from "@/lib/projects";
import { WalkerArt } from "@/components/world/WalkerArt";
import { ISLAND_THEME } from "./island-theme";

// A project's picture: its cover, or a small scene drawn from its slug when it
// has none. The same project always gets the same scene, and two projects next
// to each other don't share one picture. Same ink line as the island art.

const INK = { stroke: "#2b1d32", strokeWidth: 2.5, strokeLinejoin: "round", strokeLinecap: "round" } as const;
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

export function ProjectCover({ project, className }: { project: Pick<Project, "slug" | "island" | "cover_url">; className?: string }) {
  if (project.cover_url) {
    // Covers come from admins and creators on any https host, so a plain img:
    // next/image would need every host allow-listed.
    return <img src={project.cover_url} alt="" loading="lazy" className={cn("h-full w-full object-cover", className)} />;
  }
  const h = hash(project.slug);
  const pick = (shift: number, n: number) => (h >>> shift) % n;
  const [back, front] = HILLS[pick(0, HILLS.length)];
  const left = pick(4, 2) === 0;
  const spriteX = left ? 62 + pick(6, 40) : 178 + pick(6, 40);
  const size = 78 + pick(11, 22);
  const sunX = left ? 224 + pick(14, 50) : 50 + pick(14, 50);
  const treeX = left ? 236 : 58;
  return (
    <svg
      viewBox="0 0 320 180"
      preserveAspectRatio="xMidYMax slice"
      aria-hidden="true"
      className={cn("h-full w-full", ISLAND_THEME[project.island].bg, className)}
    >
      <circle cx={sunX} cy={42 + pick(18, 18)} r={17 + pick(21, 9)} fill="#f7f4ee" {...INK} />
      <path d={back} fill={GRASS_DARK} {...INK} />
      <Tree x={treeX} y={134} s={1} />
      <Tree x={treeX + 30} y={144} s={0.78} />
      <path d={front} fill={GRASS} {...INK} />
      <WalkerArt look={project.island} x={spriteX} y={164 - size * 0.9} size={size} face={pick(24, 3)} />
    </svg>
  );
}
