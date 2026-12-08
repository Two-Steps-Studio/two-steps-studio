import { pathD, type Point } from "./city-layout";

// A rope bridge in the same 3/4 view as the islands: a plank deck with
// depth (back edge above, front edge below the walking line), a hand rope
// on each side hung from posts standing on the two rims, and vertical
// ropes tying the hand ropes to the deck. Drawn back to front.

const INK = "#111";
const HALF = 22; // half the deck's depth on screen
const LIP = 7; // plank thickness seen from the front
const ROPE = { stroke: INK, fill: "none", strokeLinecap: "round", strokeLinejoin: "round" } as const;

const shift = (pts: readonly Point[], dy: number) => pts.map(([x, y]) => [x, y + dy] as const);
const f = (n: number) => n.toFixed(1);

function Post({ x, y, height, front }: { x: number; y: number; height: number; front: boolean }) {
  const w = front ? 13 : 10;
  return (
    <g>
      <ellipse cx={x} cy={y + 2} rx={w + 5} ry={4} fill="#fff" stroke={INK} strokeWidth={1.2} />
      <path d={`M${f(x - w / 2)} ${f(y + 2)} V${f(y - height)} h${w} V${f(y + 2)} Z`} fill="#fff" stroke={INK} strokeWidth={2.4} />
      <ellipse cx={x} cy={y - height} rx={w / 2} ry={2} fill="#fff" stroke={INK} strokeWidth={1.6} />
      {[0.18, 0.26].map((t) => (
        <path key={t} d={`M${f(x - w / 2)} ${f(y - height * (1 - t))} q${w / 2} 3 ${w} 0`} {...ROPE} strokeWidth={1.4} />
      ))}
    </g>
  );
}

export function RopeBridge({ deck, rope }: { deck: Point[]; rope: Point[] }) {
  const back = shift(deck, -HALF);
  const front = shift(deck, HALF);
  const backRope = shift(rope, -HALF);
  const frontRope = shift(rope, HALF);
  const last = deck.length - 1;
  const height = deck[0][1] - rope[0][1];

  // Deck: one band (top surface plus the plank ends seen from the front),
  // with thin seams between planks so it reads as boards, not a fence.
  const top = `${pathD(back)} ${pathD([...front].reverse()).replace("M", "L")} Z`;
  const edge = `${pathD(front)} ${pathD(shift([...front].reverse(), LIP)).replace("M", "L")} Z`;
  const seams = [];
  for (let i = 1; i < last; i++) {
    const wobble = ((i * 37) % 5) - 2; // hand-laid boards
    const [bx, by] = back[i];
    const [fx, fy] = front[i];
    seams.push(
      <path key={i} d={`M${f(bx + wobble * 0.6)} ${f(by)} L${f(fx - wobble * 0.6)} ${f(fy)} v${LIP}`} {...ROPE} strokeWidth={1.1} />,
    );
    if (i % 4 === 2) {
      seams.push(<path key={`g${i}`} d={`M${f(bx + 3)} ${f(by + HALF * 0.7)} l${f((back[i + 1][0] - bx) * 0.55)} 1`} {...ROPE} strokeWidth={0.8} />);
    }
  }
  const planks = (
    <g>
      <path d={edge} fill="#fff" stroke={INK} strokeWidth={2} />
      <path d={top} fill="#fff" stroke={INK} strokeWidth={2.2} />
      {seams}
    </g>
  );

  const hangers = (top: readonly Point[], bottom: readonly Point[]) =>
    top.slice(2, -2).map(([x, y], i) =>
      i % 3 ? null : <path key={i} d={`M${f(x)} ${f(y)} L${f(bottom[i + 2][0])} ${f(bottom[i + 2][1])}`} {...ROPE} strokeWidth={1.3} />,
    );

  return (
    <g>
      {/* back side: posts, hand rope, hangers */}
      <Post x={back[0][0] + 4} y={back[0][1]} height={height + 6} front={false} />
      <Post x={back[last][0] - 4} y={back[last][1]} height={height + 6} front={false} />
      {hangers(backRope, back)}
      <path d={pathD(backRope)} {...ROPE} strokeWidth={2.4} />
      {/* deck: two side ropes under the planks, then the planks */}
      {planks}
      {/* front side */}
      {hangers(frontRope, front)}
      <path d={pathD(frontRope)} {...ROPE} strokeWidth={2.6} />
      <Post x={front[0][0] + 4} y={front[0][1] + 6} height={height + 12} front />
      <Post x={front[last][0] - 4} y={front[last][1] + 6} height={height + 12} front />
    </g>
  );
}
