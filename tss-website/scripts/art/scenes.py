#!/usr/bin/env python3
"""Small floating islands with one prop each, for pages that had no picture of
their own (Music, Podcasts, Tools, Community...).

Every scene is drawn twice from the same shapes:
  public/art/scenes/scene-<name>.svg                  flat colours, what the site shows
  ../do-pomalowania/line-art-svg/scene-<name>.svg     black and white, to paint on

A painted public/art/color/scene-<name>.png replaces the flat version by its
name (src/lib/art.ts), so nobody waits for the painting. Run from anywhere:
  python3 scripts/art/scenes.py
"""
import math
import random
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
FLAT = ROOT / "public/art/scenes"
LINE = ROOT.parent / "do-pomalowania/line-art-svg"
W, H = 800, 600
TOP = 120  # nothing is drawn higher than this
INK = "#111"

STUDIO, GAMES, RECORDS, DEV, FILMS = ("#1bbdbd", "#2a7f82"), ("#dc3545", "#8f1020"), ("#ad83f8", "#8040ff"), ("#ffcb2f", "#b8912a"), ("#3f9d4a", "#2f7238")
GRASS, GRASS_D = "#1fbd25", "#17921c"
WOOD, WOOD_D = "#c98a4b", "#9a6431"
DARK, DARK_D = "#2b2b33", "#17171d"
GREY, GREY_D = "#b9bcc4", "#8d919b"
WHITE, WHITE_D = "#ffffff", "#dcdde2"
SKY, RED, YELLOW, ORANGE = "#5cc6f2", "#ff3b30", "#ffd84d", "#ff8a1f"


class Art:
    """Collects shapes. In line mode every fill is white and shading is left out."""

    def __init__(self, line: bool):
        self.line = line
        self.out: list[str] = []

    def _style(self, fill, sw):
        f = "none" if fill is None else ("#fff" if self.line else fill)
        return f'fill="{f}" stroke="{INK}" stroke-width="{sw}" stroke-linecap="round" stroke-linejoin="round"'

    def p(self, d, fill=None, sw=5):
        self.out.append(f'<path d="{d}" {self._style(fill, sw)}/>')

    def r(self, x, y, w, h, fill=None, rx=6, sw=5):
        self.out.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{rx}" {self._style(fill, sw)}/>')

    def e(self, cx, cy, rx, ry=None, fill=None, sw=5):
        self.out.append(f'<ellipse cx="{cx}" cy="{cy}" rx="{rx}" ry="{rx if ry is None else ry}" {self._style(fill, sw)}/>')

    def dot(self, cx, cy, r):
        self.out.append(f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="{INK}"/>')

    def shade(self, d, fill):
        if not self.line:
            self.out.append(f'<path d="{d}" fill="{fill}"/>')

    def box(self, x, y, w, h, fill, dark, rx=6, side=0.2):
        """A rectangle with its right side in shadow."""
        self.r(x, y, w, h, fill, rx, 0)
        s = w * side
        self.shade(f"M{x + w - s} {y} H{x + w - rx} Q{x + w} {y} {x + w} {y + rx} V{y + h - rx} Q{x + w} {y + h} {x + w - rx} {y + h} H{x + w - s} Z", dark)
        self.r(x, y, w, h, None, rx)

    def open(self, transform):
        self.out.append(f'<g transform="{transform}">')

    def close(self):
        self.out.append("</g>")


# ---------- the island and what grows on it ----------

CX, GY, RX, RY = 400, 480, 345, 78


def island(a: Art, colour, seed):
    c, d = colour
    rnd = random.Random(seed)
    rock = f"M{CX - RX} {GY} Q{CX - RX + 12} {GY + 62} {CX - 262} {GY + 84} L{CX - 222} {GY + 130} L{CX - 168} {GY + 122} L{CX - 120} {GY + 182} L{CX - 78} {GY + 162} L{CX - 20} {GY + 226} L{CX + 34} {GY + 172} L{CX + 86} {GY + 192} L{CX + 140} {GY + 128} L{CX + 206} {GY + 136} L{CX + 262} {GY + 84} Q{CX + RX - 12} {GY + 62} {CX + RX} {GY} Z"
    a.p(rock, c, 0)
    a.shade(f"M{CX + 250} {GY + 20} Q{CX + 150} {GY + 96} {CX + 20} {GY + 116} Q{CX - 110} {GY + 134} {CX - 222} {GY + 130} L{CX - 168} {GY + 122} L{CX - 120} {GY + 182} L{CX - 78} {GY + 162} L{CX - 20} {GY + 226} L{CX + 34} {GY + 172} L{CX + 86} {GY + 192} L{CX + 140} {GY + 128} L{CX + 206} {GY + 136} L{CX + 262} {GY + 84} Q{CX + RX - 12} {GY + 62} {CX + RX} {GY} Z", d)
    a.p(rock)
    for x, y1, y2 in ((-196, 96, 122), (-130, 104, 160), (-66, 110, 152), (-14, 116, 204), (48, 112, 160), (110, 106, 150), (176, 98, 126)):
        a.p(f"M{CX + x} {GY + y1} l{rnd.randint(-8, 8)} {(y2 - y1) // 2} l{rnd.randint(-6, 10)} {(y2 - y1) // 2}", sw=3)
    a.p(f"M{CX - 250} {GY + 66} q60 26 118 20 M{CX - 40} {GY + 96} q70 8 128 -10 M{CX + 150} {GY + 78} q44 -6 80 -26", sw=3)
    # Turf: a dark rim under a lighter top.
    a.e(CX, GY + 9, RX, RY, GRASS_D)
    a.e(CX, GY, RX, RY - 2, GRASS)
    for i in range(23):
        t = math.pi * (0.08 + 0.84 * i / 22)
        x, y = CX + RX * 0.985 * math.cos(t), GY + 9 + RY * math.sin(t)
        a.p(f"M{x - 7:.0f} {y - 1:.0f} l6 {rnd.randint(9, 14)} l6 -{rnd.randint(9, 13)}", sw=3)
    for _ in range(26):
        t, k = rnd.uniform(0, 2 * math.pi), rnd.uniform(0.35, 0.86)
        x, y = CX + RX * k * math.cos(t), GY + (RY - 6) * k * math.sin(t)
        a.p(f"M{x:.0f} {y:.0f} l3 -8 l3 8", sw=2.5)


def pine(a: Art, x, y, s=1.0):
    a.open(f"translate({x} {y}) scale({s})")
    a.box(-9, -34, 18, 36, WOOD, WOOD_D, 2, 0.4)
    for top, w, base in ((-104, 58, -26), (-142, 48, -72), (-178, 36, -114)):
        d = f"M0 {top} L{w} {base} Q{w * .5} {base + 9} 0 {base + 3} Q{-w * .5} {base + 9} {-w} {base} Z"
        a.p(d, "#2f7d4b", 0)
        a.shade(f"M0 {top} L{w} {base} Q{w * .5} {base + 9} {w * .12} {base + 4} Z", "#1f5a35")
        a.p(d)
    a.close()


def tree(a: Art, x, y, s=1.0):
    a.open(f"translate({x} {y}) scale({s})")
    a.p("M-11 2 Q-5 -36 -10 -70 H10 Q6 -36 12 2 Z", WOOD)
    crown = "M-52 -84 Q-72 -118 -42 -136 Q-34 -176 6 -166 Q46 -172 48 -134 Q74 -112 50 -84 Q28 -62 0 -72 Q-32 -60 -52 -84 Z"
    a.p(crown, "#15803c", 0)
    a.shade("M48 -134 Q74 -112 50 -84 Q28 -62 0 -72 Q-32 -60 -50 -82 Q10 -78 48 -134 Z", "#0d5c2a")
    a.p(crown)
    a.p("M-30 -118 q8 -10 18 -4 M4 -140 q10 -8 20 0 M8 -100 q10 -6 18 2", sw=3)
    a.close()


def lamp(a: Art, x, y, s=1.0):
    a.open(f"translate({x} {y}) scale({s})")
    a.e(0, 0, 13, 5, DARK, 4)
    a.p("M0 -2 V-104", sw=6)
    a.p("M-11 -106 L-15 -136 H15 L11 -106 Z", YELLOW, 4)
    a.p("M-19 -136 L0 -152 L19 -136 Z", DARK, 4)
    a.close()


def bush(a: Art, x, y, s=1.0):
    a.open(f"translate({x} {y}) scale({s})")
    a.p("M-40 2 Q-54 -22 -30 -28 Q-22 -52 4 -42 Q30 -48 32 -24 Q52 -14 40 2 Z", "#23a045")
    a.p("M-18 -20 q8 -8 16 0 M8 -16 q8 -8 14 0", sw=3)
    a.close()


def mushroom(a: Art, x, y, s=1.0, cap=RED):
    a.open(f"translate({x} {y}) scale({s})")
    a.p("M-6 0 Q-3 -12 -6 -20 H6 Q3 -12 7 0 Z", WHITE, 3.5)
    a.p("M-19 -18 Q-16 -40 0 -40 Q16 -40 19 -18 Z", cap, 3.5)
    a.e(-7, -27, 3.4, fill=WHITE, sw=2)
    a.e(6, -31, 3.4, fill=WHITE, sw=2)
    a.close()


def flower(a: Art, x, y, c=YELLOW):
    a.p(f"M{x} {y} v-17", sw=3)
    for dx, dy in ((-6, 0), (6, 0), (0, -6), (0, 6)):
        a.e(x + dx, y - 22 + dy, 4.6, fill=c, sw=2.5)
    a.e(x, y - 22, 3.6, fill=WHITE, sw=2.5)


def stone(a: Art, x, y, s=1.0):
    a.open(f"translate({x} {y}) scale({s})")
    a.p("M-22 0 Q-26 -14 -10 -20 Q8 -26 18 -12 Q28 -2 20 2 Z", GREY)
    a.p("M-6 -12 l8 4", sw=3)
    a.close()


def rim(a: Art, seed):
    """Flowers, mushrooms and stones along the front edge."""
    rnd = random.Random(seed)
    things = ["m", "f", "s", "f", "m", "f", "s", "f"]
    rnd.shuffle(things)
    for i, kind in enumerate(things):
        t = math.pi * (0.13 + 0.74 * i / 7) + rnd.uniform(-0.04, 0.04)
        x, y = CX + RX * 0.9 * math.cos(t), GY + (RY - 6) * 0.9 * math.sin(t) + 2
        if kind == "m":
            mushroom(a, round(x), round(y), rnd.uniform(0.7, 0.95), rnd.choice([RED, ORANGE]))
        elif kind == "f":
            flower(a, round(x), round(y), rnd.choice([YELLOW, "#ff5fa8", RED, "#c86bff"]))
        else:
            stone(a, round(x), round(y), rnd.uniform(0.6, 0.9))


# ---------- sprites: the family of generate-lineart.py ----------

def sprite(a: Art, x, y, colour, s=1.7, face="happy", prop=None, left="down", right="down", flip=False):
    c, d = colour
    k = 1 / s
    a.open(f"translate({x} {y}) scale({-s if flip else s} {s})")
    arms = {"down": "M{0}27 -30 q{0}12 2 {0}14 10", "up": "M{0}26 -34 q{0}14 -6 {0}15 -20", "out": "M{0}27 -32 q{0}10 0 {0}20 -4"}
    a.e(-12, -3, 10, 5, c, 5 * k)
    a.e(12, -3, 10, 5, c, 5 * k)
    body = "M-28 -16 Q-32 -56 0 -74 Q32 -56 28 -16 Q24 -4 0 -4 Q-24 -4 -28 -16 Z"
    a.p(body, c, 0)
    a.shade("M27 -40 Q30 -28 28 -16 Q24 -4 0 -4 Q-6 -4 -10 -5 Q4 -12 8 -20 Q22 -22 27 -40 Z", d)
    a.p(body, None, 5 * k)
    a.p("M-6 -74 q4 -10 12 -8" if not flip else "M6 -74 q-4 -10 -12 -8", sw=4 * k)
    a.p(arms[left].format("-"), sw=5 * k)
    a.p(arms[right].format(""), sw=5 * k)
    if face == "bliss":
        a.p("M-13 -42 q4 3 8 0 M5 -42 q4 3 8 0", sw=4 * k)
        a.p("M-5 -32 q5 4 10 0", sw=4 * k)
    elif face == "wonder":
        a.dot(-9, -42, 4.5)
        a.dot(9, -42, 4.5)
        a.e(0, -30, 3, 4, RED, 4 * k)
    else:
        a.dot(-9, -42, 3.6)
        a.dot(9, -42, 3.6)
        a.p("M-6 -33 q6 6 12 0", sw=4 * k)
    if prop == "headphones":
        a.p("M-30 -44 Q-34 -84 0 -84 Q34 -84 30 -44", sw=8 * k)
        a.r(-37, -50, 11, 20, WHITE, 5, 5 * k)
        a.r(26, -50, 11, 20, WHITE, 5, 5 * k)
    elif prop == "pad":
        a.r(-22, -22, 44, 18, WHITE, 9, 5 * k)
        a.p("M-14 -13 h8 M-10 -17 v8", sw=4 * k)
        a.dot(9, -15, 2.2)
        a.dot(15, -11, 2.2)
    elif prop == "laptop":
        a.r(-20, -23, 40, 20, WHITE, 3, 5 * k)
        a.p("M-6 -17 l-5 4 l5 4 M6 -17 l5 4 l-5 4", sw=4 * k)
    elif prop == "letter":
        a.r(-19, -24, 38, 22, WHITE, 2, 5 * k)
        a.p("M-19 -23 L0 -10 L19 -23", sw=4 * k)
    elif prop == "paper":
        a.r(-17, -28, 34, 25, WHITE, 1, 5 * k)
        a.p("M-11 -21 h22 M-11 -15 h10 M-11 -10 h10 M3 -15 h8 v6 h-8 z", sw=3 * k)
    a.close()


# ---------- props ----------

def speaker(a: Art, x, y, w=110, h=200):
    a.box(x, y, w, h, DARK, DARK_D, 8)
    for cy, r in ((y + h * .27, w * .2), (y + h * .66, w * .34)):
        a.e(x + w / 2, cy, r, fill=GREY)
        a.e(x + w / 2, cy, r * .62, fill=DARK, sw=4)
        a.e(x + w / 2, cy, r * .24, fill=GREY, sw=3)


def quad(p00, p10, p11, p01):
    """Bilinear map of the unit square onto a slab's top."""
    def at(u, v):
        return tuple((1 - u) * (1 - v) * p00[i] + u * (1 - v) * p10[i] + u * v * p11[i] + (1 - u) * v * p01[i] for i in (0, 1))
    return at


def cell(at, u, v, du, dv):
    pts = [at(u, v), at(u + du, v), at(u + du, v + dv), at(u, v + dv)]
    return "M" + " L".join(f"{x:.1f} {y:.1f}" for x, y in pts) + " Z"


def knob(a: Art, x, y, r, fill=WHITE, angle=-40):
    a.e(x, y, r, fill=fill, sw=4)
    t = math.radians(angle - 90)
    a.p(f"M{x} {y} L{x + r * .8 * math.cos(t):.1f} {y + r * .8 * math.sin(t):.1f}", sw=4)


# ---------- scenes ----------

def music(a):
    pine(a, 132, 452, .95)
    tree(a, 672, 450, 1)
    speaker(a, 190, 262)
    # Record player on a cabinet.
    a.box(330, 400, 210, 92, WOOD, WOOD_D, 6)
    a.p("M435 404 V490", sw=4)
    a.dot(420, 446, 5)
    a.dot(450, 446, 5)
    at = quad((346, 352), (524, 352), (548, 392), (322, 392))
    a.p("M322 392 H548 V408 H322 Z", RECORDS[1])
    a.p(cell(at, 0, 0, 1, 1), RECORDS[0])
    a.e(418, 371, 78, 15, DARK)
    a.e(418, 371, 52, 9.5, None, 2.5) if a.line else a.out.append('<ellipse cx="418" cy="371" rx="52" ry="9.5" fill="none" stroke="#6b6b78" stroke-width="2.5"/>')
    a.e(418, 371, 24, 5, RED, 3)
    a.p("M520 362 Q514 344 494 352 L466 369", sw=6)
    a.e(520, 364, 9, 5, GREY, 4)
    # A record leaning on the speaker.
    a.e(268, 452, 47, fill=DARK)
    a.e(268, 452, 17, fill=YELLOW, sw=4)
    a.dot(268, 452, 3.5)
    sprite(a, 612, 512, RECORDS, 1.85, "bliss", "headphones", "up", "up")


def podcasts(a):
    tree(a, 138, 450, .95)
    lamp(a, 688, 456, 1.05)
    # A studio microphone taller than its guests.
    a.e(400, 486, 78, 19, DARK)
    a.p("M400 482 V360", sw=13)
    a.p("M314 232 Q306 366 400 366 Q494 366 486 232", sw=9)
    a.r(336, 138, 128, 204, GREY, 62, 0)
    a.shade("M424 140 Q464 154 464 200 V282 Q464 330 424 340 Q440 300 440 240 Q440 180 424 140 Z", GREY_D)
    a.r(336, 138, 128, 204, None, 62)
    a.p("M336 246 H464 M336 268 H464", sw=5)
    if not a.line:
        a.out.append(f'<rect x="338.5" y="248.500" width="123" height="17" fill="{RECORDS[0]}"/>')
    a.p("M350 176 H450 M343 200 H457 M343 224 H457 M372 146 V244 M400 140 V244 M428 146 V244", sw=3)
    a.p("M372 290 H428", sw=6)
    for x, w in ((222, 1), (578, 1)):
        a.p(f"M{x - 34} 462 L{x - 40} 506 M{x + 34} 462 L{x + 40} 506", sw=7)
        a.e(x, 460, 48, 13, WOOD)
    sprite(a, 222, 462, RECORDS, 1.75, "happy", "headphones", "down", "out")
    sprite(a, 578, 462, GAMES, 1.75, "wonder", None, "up", "down")


def beats(a):
    speaker(a, 116, 288, 96, 172)
    speaker(a, 590, 288, 96, 172)
    sprite(a, 400, 416, RECORDS, 2.05, "bliss", "headphones", "out", "out")
    top = quad((232, 390), (568, 390), (626, 490), (174, 490))
    a.p("M174 490 H626 V520 Q626 526 618 526 H182 Q174 526 174 520 Z", DARK_D)
    a.p(cell(top, 0, 0, 1, 1), DARK)
    a.p(cell(top, .05, .1, .3, .3), "#9ff0e2", 4)
    a.p("M%.0f %.0f l14 -9 l12 14 l14 -18 l14 16 l12 -6" % top(.08, .3), sw=3)
    for i, ang in enumerate((-60, 10, 50)):
        x, y = top(.1 + i * .1, .68)
        knob(a, round(x), round(y), 15, WHITE, ang)
    pads = [RED, ORANGE, YELLOW, STUDIO[0], RECORDS[0], "#ff5fa8", FILMS[0], SKY]
    for r in range(2):
        for c in range(4):
            a.p(cell(top, .42 + c * .14, .1 + r * .42, .115, .34), pads[r * 4 + c], 4)


def plugins(a):
    pine(a, 128, 456, 1)
    # A plugin window as big as a wall.
    a.p("M226 470 L214 494 M544 470 L556 494", sw=9)
    a.r(182, 164, 406, 312, DARK, 16)
    a.p("M182 210 H588", sw=5)
    for i, c in enumerate((RED, YELLOW, FILMS[0])):
        a.e(208 + i * 22, 188, 7, fill=c, sw=3)
    a.r(208, 232, 206, 104, RECORDS[0], 10)
    a.p("M220 290 Q236 240 252 284 T284 284 T316 284 T348 284 T380 284 L402 284", sw=5)
    a.e(500, 288, 56, fill=WHITE)
    a.e(500, 288, 38, fill=RECORDS[1], sw=4)
    a.p("M500 288 L526 262", sw=7)
    for i in range(9):
        t = math.radians(-220 + i * 32.5)
        a.p(f"M{500 + 64 * math.cos(t):.0f} {288 + 64 * math.sin(t):.0f} L{500 + 72 * math.cos(t):.0f} {288 + 72 * math.sin(t):.0f}", WHITE if a.line else None, 3) if a.line else a.out.append(f'<path d="M{500 + 63 * math.cos(t):.0f} {288 + 63 * math.sin(t):.0f} L{500 + 72 * math.cos(t):.0f} {288 + 72 * math.sin(t):.0f}" stroke="#fff" stroke-width="4" stroke-linecap="round"/>')
    for i, v in enumerate((388, 418, 374, 404)):
        x = 232 + i * 52
        a.r(x - 5, 358, 10, 94, WHITE, 5, 3.5)
        a.r(x - 16, v, 32, 18, [YELLOW, STUDIO[0], RED, FILMS[0]][i], 5, 4)
    for i in range(3):
        knob(a, 452 + i * 48, 414, 17, [STUDIO[0], YELLOW, RED][i], -50 + i * 45)
    sprite(a, 642, 508, RECORDS, 1.95, "happy", "headphones", "up", "down")
    bush(a, 98, 500, .8)


def library(a):
    pine(a, 700, 452, .9)
    # Arcade cabinet.
    a.box(152, 172, 152, 316, GAMES[0], GAMES[1], 10, .16)
    a.r(140, 160, 176, 52, YELLOW, 8)
    for x in (176, 280):
        a.p(f"M{x} 172 l4 9 l10 1 l-7 7 l2 10 l-9 -5 l-9 5 l2 -10 l-7 -7 l10 -1 z", WHITE, 3.5)
    a.p("M208 194 v-8 h8 v-8 h8 v8 h8 v-8 h8 v8 h8 v8 h-8 v6 h-8 v-6 h-8 v6 h-8 v-6 z", GAMES[0], 3.5)
    a.r(170, 228, 116, 96, "#123a5a", 8)
    if not a.line:
        a.out.append('<g fill="#8df58a"><rect x="190" y="248" width="12" height="12"/><rect x="214" y="248" width="12" height="12"/><rect x="238" y="248" width="12" height="12"/><rect x="202" y="270" width="12" height="12"/><rect x="226" y="270" width="12" height="12"/></g><rect x="214" y="300" width="26" height="10" fill="#fff"/>')
    else:
        a.p("M190 248 h12 v12 h-12 z M214 248 h12 v12 h-12 z M238 248 h12 v12 h-12 z M202 270 h12 v12 h-12 z M226 270 h12 v12 h-12 z M214 300 h26 v10 h-26 z", sw=3)
    a.p("M152 336 H304 L322 378 H134 Z", DARK)
    a.p("M176 360 V342", sw=6)
    a.e(176, 338, 9, fill=RED, sw=4)
    for x, c in ((236, YELLOW), (260, STUDIO[0]), (284, WHITE)):
        a.e(x, 357, 8, 5.5, c, 3.5)
    a.r(202, 402, 52, 60, DARK, 5, 4)
    a.p("M220 418 v14 M236 418 v14", sw=5)
    # A shelf of games.
    a.box(368, 250, 200, 240, WOOD, WOOD_D, 6, .08)
    a.r(382, 264, 172, 212, "#6f4520", 2, 4)
    colours = [GAMES[0], STUDIO[0], YELLOW, RECORDS[0], FILMS[0], ORANGE, SKY, WHITE]
    rnd = random.Random(5)
    for row, base in enumerate((330, 400, 470)):
        x = 388
        i = row * 3
        while x < 526:
            w, h = rnd.choice([16, 20, 24]), rnd.choice([42, 48, 52])
            a.r(x, base - h, w, h, colours[i % 8], 2, 3.5)
            a.p(f"M{x + w / 2} {base - h + 8} v12", sw=3)
            x += w + 1
            i += 1
        a.p(f"M382 {base + 3} H554", sw=6)
    sprite(a, 640, 512, GAMES, 1.85, "happy", "pad")


def games_about(a):
    tree(a, 142, 450, 1)
    lamp(a, 700, 460, 1)
    # Easel with a level sketched on it.
    a.p("M400 168 L400 476 M330 200 L268 510 M470 200 L532 510", sw=10)
    a.p("M282 400 H518 V418 H282 Z", WOOD)
    a.r(258, 178, 284, 222, WHITE, 4)
    a.p("M280 372 H360 V340 H420 V306 H484 V372 H520", FILMS[0] if not a.line else None, 5)
    a.p("M474 306 V252", sw=5)
    a.p("M474 254 L506 266 L474 280 Z", GAMES[0], 4)
    a.p("M300 340 q24 -62 62 -28", sw=4)
    a.p("M354 298 l10 15 l-18 4", sw=4)
    a.e(300, 352, 11, 13, GAMES[0], 4)
    for x in (384, 402):
        a.e(x, 318, 7, fill=YELLOW, sw=3)
    a.p("M296 208 h34 M296 220 h22", sw=3)
    a.e(500, 214, 13, fill=YELLOW, sw=4)
    a.box(204, 486, 34, 30, YELLOW, DEV[1], 3)
    a.p("M212 486 l-6 -30 M221 486 l0 -36 M230 486 l8 -28", sw=5)
    sprite(a, 612, 512, GAMES, 1.95, "wonder", None, "up", "down")
    for x, y in ((330, 522), (438, 528)):
        a.p(f"M{x - 13} {y} l-3 -13 l11 -9 l14 3 l6 12 l-9 9 z", WHITE, 4)
        a.p(f"M{x - 6} {y - 12} l8 4 l-4 6", sw=2.5)


def tools(a):
    pine(a, 700, 454, 1)
    # Peg wall over a workbench.
    a.box(168, 178, 380, 196, WOOD, WOOD_D, 6, .06)
    for x in range(192, 540, 28):
        for y in range(200, 362, 28):
            a.dot(x, y, 2)
    a.p("M214 214 h62 v26 h-22 v92 h-16 v-92 h-24 z", GREY)            # hammer
    a.p("M238 262 h16 v70 h-16 z", RED, 4)
    a.p("M330 208 q-22 6 -16 28 q4 12 14 14 v82 q8 12 18 0 v-82 q12 -4 14 -16 q4 -20 -14 -26 v22 h-16 z", SKY)   # wrench
    a.p("M396 212 H508 L508 252 L484 262 H476 Q470 244 456 250 L396 236 Z", GREY)   # saw
    a.p("M396 236 l8 8 l6 -5 l8 9 l6 -6 l8 9 l6 -6 l8 8", sw=3.5)
    a.p("M400 292 v46 h12 v-46 z M398 292 l8 -20 l8 20 z", YELLOW, 4)     # pencil
    a.e(462, 314, 26, fill=RED)                                              # tape
    a.e(462, 314, 10, fill=WHITE, sw=4)
    a.p("M196 408 V508 M520 408 V508", sw=14)
    a.box(150, 384, 416, 30, WOOD, WOOD_D, 6, .06)
    # Toolbox and a mug on the bench.
    a.p("M262 344 Q262 322 284 322 H330 Q352 322 352 344", sw=7)
    a.box(236, 342, 142, 44, RED, GAMES[1], 5)
    a.r(292, 352, 30, 14, YELLOW, 3, 4)
    a.r(440, 352, 32, 34, WHITE, 4, 4)
    a.p("M472 360 q16 2 0 18", sw=4)
    a.e(318, 502, 30, fill=GREY)
    a.e(318, 502, 11, fill=WHITE, sw=4)
    for i in range(8):
        t = math.radians(i * 45)
        a.p(f"M{318 + 30 * math.cos(t):.0f} {502 + 30 * math.sin(t):.0f} l{9 * math.cos(t):.0f} {9 * math.sin(t):.0f}", sw=8)
    sprite(a, 622, 514, DEV, 1.95, "happy", "laptop")


def dev_about(a):
    tree(a, 694, 452, .95)
    # Server rack.
    a.box(124, 228, 118, 256, DARK, DARK_D, 8)
    for i in range(5):
        y = 244 + i * 46
        a.r(136, y, 84, 34, GREY, 4, 4)
        a.p(f"M146 {y + 12} h32 M146 {y + 22} h32", sw=3)
        a.e(204, y + 17, 5.5, fill=[FILMS[0], YELLOW, FILMS[0], RED, FILMS[0]][i], sw=3)
    # Desk with a big screen.
    a.p("M296 420 V508 M560 420 V508", sw=13)
    a.box(270, 398, 316, 26, WOOD, WOOD_D, 5, .08)
    a.p("M410 352 L402 396 H452 L444 352 Z", GREY)
    a.r(308, 176, 238, 178, DARK, 12)
    a.r(322, 190, 210, 150, "#14323c", 5, 4)
    bars = [(0, 60, YELLOW), (18, 92, STUDIO[0]), (18, 50, "#ff8fb8"), (36, 104, WHITE), (36, 66, RECORDS[0]), (18, 78, FILMS[0]), (0, 36, YELLOW)]
    for i, (dx, w, c) in enumerate(bars):
        a.r(338 + dx, 204 + i * 18, w, 8, c, 4, 2 if a.line else 0)
    a.r(346, 384, 92, 14, WHITE, 4, 4)
    a.e(466, 391, 13, 7, WHITE, 4)
    a.p("M530 398 V370 H562 V398 Z", RED, 4)
    a.p("M546 370 Q530 350 536 336 Q548 346 546 370 Q552 340 566 338 Q566 358 546 370", GRASS, 3.5)
    sprite(a, 640, 516, DEV, 1.95, "wonder", "laptop")
    a.p("M242 470 Q262 500 286 486 T330 500", sw=4)


def community(a):
    pine(a, 112, 452, .95)
    pine(a, 176, 436, .75)
    # Tent.
    a.p("M560 440 L632 300 L716 440 Z", STUDIO[0])
    a.shade("M632 300 L716 440 H650 Z", STUDIO[1])
    a.p("M632 300 L716 440 M632 300 L612 440 H650 Z", DARK_D if not a.line else "#fff")
    sprite(a, 304, 440, GAMES, 1.6, "happy", None, "down", "up")
    sprite(a, 498, 446, FILMS, 1.6, "bliss", None, "up", "down")
    # Fire on crossed logs.
    a.p("M400 498 Q330 470 366 416 Q372 440 384 440 Q372 392 412 352 Q412 392 434 412 Q440 402 438 390 Q476 440 440 486 Q424 500 400 498 Z", ORANGE)
    a.p("M402 496 Q366 480 386 446 Q392 458 400 456 Q396 430 414 412 Q418 438 430 450 Q440 484 402 496 Z", YELLOW, 4)
    for d in ("M338 506 L452 484 L456 500 L342 522 Z", "M462 506 L348 484 L344 500 L458 522 Z"):
        a.p(d, WOOD)
    for x in (342, 458):
        a.e(x, 514, 7, 9, "#e8b47c", 4)
    sprite(a, 196, 508, RECORDS, 1.75, "bliss", "headphones", "down", "out")
    sprite(a, 604, 510, DEV, 1.75, "happy", None, "out", "down")
    # A marshmallow on a stick.
    a.p("M568 446 L474 424", sw=5)
    a.r(456, 412, 26, 20, WHITE, 6, 4)


def journal(a):
    lamp(a, 138, 460, 1.05)
    tree(a, 700, 448, .95)
    # Newspaper kiosk.
    a.box(208, 262, 300, 226, FILMS[0], FILMS[1], 4, .12)
    a.r(236, 300, 214, 84, "#143c38", 4)
    a.p("M224 384 H470 V402 H224 Z", WOOD)
    for i in range(4):
        x = 244 + i * 52
        a.r(x, 318, 42, 58, WHITE, 2, 4)
        a.p(f"M{x + 7} 328 h28", sw=5)
        a.p(f"M{x + 7} 340 h28 M{x + 7} 366 h28", sw=2.5)
        a.r(x + 7, 346, 28, 13, [RED, STUDIO[0], YELLOW, RECORDS[0]][i], 1, 2.5)
    n, x0, x1 = 7, 186, 530
    step = (x1 - x0) / n
    for i in range(n):
        x = x0 + i * step
        inner = 214 + i * (288 / n)
        a.p(f"M{inner:.0f} 206 H{inner + 288 / n:.0f} L{x + step:.0f} 268 Q{x + step / 2:.0f} 292 {x:.0f} 268 Z", RED if i % 2 == 0 else WHITE)
    a.r(268, 160, 178, 44, YELLOW, 8)
    a.p("M292 172 v20 M292 172 l12 20 v-20 M318 172 h12 M318 182 h10 M318 192 h12 M318 172 v20 M342 172 l5 20 l6 -13 l6 13 l5 -20 M392 174 q-14 -4 -14 5 q14 2 14 9 q-2 7 -14 2", sw=4)
    a.box(232, 420, 92, 66, WOOD, WOOD_D, 3)
    for i in range(3):
        a.r(238 + i * 3, 408 - i * 9, 78, 9, WHITE, 2, 3)
    a.box(350, 446, 80, 42, YELLOW, DEV[1], 3)
    sprite(a, 594, 514, STUDIO, 1.95, "happy", "paper")


def collaborate(a):
    tree(a, 124, 450, .9)
    pine(a, 694, 448, .9)
    # A tower built from every department's block.
    blocks = [(286, 414, STUDIO), (372, 414, GAMES), (458, 414, DEV), (328, 332, RECORDS), (414, 332, FILMS)]
    for x, y, c in blocks:
        a.box(x, y, 82, 80, c[0], c[1], 6, .22)
    a.r(306, 436, 34, 36, WHITE, 3, 4)
    a.p("M323 436 v36 M306 454 h34", sw=3)
    a.p("M396 454 h30 M411 439 v30", sw=8)
    a.p("M484 444 l-12 11 l12 11 M508 444 l12 11 l-12 11", sw=6)
    a.p("M362 386 v-34 l22 -5 v34", sw=5)
    a.e(355, 388, 8, 6, INK, 3)
    a.e(377, 382, 8, 6, INK, 3)
    a.p("M444 352 l26 19 l-26 19 z", WHITE, 4)
    # The last piece goes on top.
    sprite(a, 340, 332, STUDIO, 1.5, "happy", None, "down", "up")
    a.box(388, 184, 64, 64, ORANGE, "#c65f00", 6, .22)
    a.p("M420 196 l6 13 l14 1 l-10 9 l3 14 l-13 -7 l-13 7 l3 -14 l-10 -9 l14 -1 z", YELLOW, 3.5)
    sprite(a, 500, 332, DEV, 1.5, "bliss", None, "up", "down")
    # Ladder.
    a.p("M236 512 L286 330 M272 520 L318 340", sw=7)
    for i in range(6):
        y = 494 - i * 29
        a.p(f"M{241 + i * 8} {y} L{278 + i * 7.6:.0f} {y + 6}", sw=6)
    sprite(a, 612, 514, GAMES, 1.8, "wonder", None, "up", "up")


def contact(a):
    pine(a, 150, 452, 1)
    bush(a, 650, 456, 1.1)
    # Mailbox full of letters.
    a.box(356, 374, 32, 124, WOOD, WOOD_D, 3, .4)
    a.r(290, 186, 74, 60, WHITE, 2, 4)
    a.open("rotate(-16 330 240)")
    a.r(286, 196, 82, 56, WHITE, 2, 4)
    a.p("M286 198 L327 226 L368 198", sw=4)
    a.close()
    a.p("M262 376 V290 Q262 238 310 238 H438 Q486 238 486 290 V376 Z", STUDIO[0], 0)
    a.shade("M438 238 Q486 238 486 290 V376 H358 V290 Q358 238 310 238 Z", STUDIO[1])
    a.p("M262 376 V290 Q262 238 310 238 H438 Q486 238 486 290 V376 Z")
    a.p("M262 376 V290 Q262 238 310 238 Q358 238 358 290 V376 Z", DARK)
    a.open("rotate(8 320 330)")
    a.r(274, 300, 78, 54, WHITE, 2, 4)
    a.p("M274 302 L313 330 L352 302", sw=4)
    a.close()
    a.p("M262 376 H358 L340 402 H236 Z", STUDIO[0])
    a.p("M438 300 V214", sw=7)
    a.p("M438 212 H486 V242 H438 Z", RED)
    a.e(438, 302, 8, fill=GREY, sw=4)
    sprite(a, 572, 512, STUDIO, 2, "happy", "letter")
    a.open("rotate(-7 250 520)")
    a.r(214, 498, 62, 40, WHITE, 2, 4)
    a.p("M214 500 L245 520 L276 500", sw=4)
    a.close()


def download(a):
    tree(a, 118, 452, .95)
    lamp(a, 704, 462, 1)
    a.p("M356 424 L340 490 H468 L452 424 Z", GREY)
    a.shade("M430 424 H452 L468 490 H430 Z", GREY_D)
    a.e(404, 492, 104, 17, GREY)
    a.r(190, 158, 428, 272, DARK, 18)
    a.r(208, 176, 392, 222, SKY, 6, 4)
    a.dot(404, 414, 5)
    a.p("M212 340 Q260 306 320 334 Q392 300 460 336 Q530 308 596 338 V394 H212 Z", GRASS, 4)
    a.p("M240 230 q-4 -18 16 -18 q8 -16 26 -6 q18 0 16 16 q0 10 -12 10 h-34 q-10 0 -12 -2 z", WHITE, 4)
    a.p("M508 214 q-2 -14 14 -14 q8 -12 22 -4 q14 0 14 14 q0 8 -10 8 h-30 q-10 0 -10 -4 z", WHITE, 4)
    a.p("M380 200 H428 V268 H464 L404 332 L344 268 H380 Z", YELLOW)
    a.p("M340 362 H468", sw=11)
    a.r(268, 500, 150, 26, WHITE, 6)
    a.p("M282 509 h122 M282 517 h122", sw=3)
    sprite(a, 566, 516, STUDIO, 1.9, "happy", None, "up", "down")


def recruitment(a):
    pine(a, 672, 446, .95)
    bush(a, 128, 470, .9)
    # An open door on its own.
    a.box(286, 154, 208, 336, WOOD, WOOD_D, 4, .08)
    a.r(312, 180, 156, 310, "#fff0b8", 2)
    a.p("M340 262 q-3 -16 14 -16 q8 -12 22 -4 q14 0 14 14 q0 8 -10 8 h-28 q-12 0 -12 -2 z", WHITE, 3.5)
    a.p("M314 420 Q356 380 398 412 Q432 388 466 416 V488 H314 Z", GRASS, 4)
    a.p("M372 488 Q384 446 402 414 Q410 450 432 488 Z", YELLOW, 3.5)
    a.p("M312 180 L214 208 V520 L312 490 Z", DEV[0])
    a.p("M296 208 L230 226 V330 L296 316 Z M296 340 L230 354 V482 L296 462 Z", DEV[1], 4)
    a.e(232, 344, 7, 9, GREY, 4)
    a.p("M322 498 H474 L494 526 H300 Z", RED)
    a.p("M336 506 H462 M328 516 H472", sw=3)
    # Signpost.
    a.box(556, 330, 16, 168, WOOD, WOOD_D, 2, .4)
    a.p("M506 336 H608 L632 358 L608 380 H506 Z", WHITE)
    a.p("M526 358 h66 M578 346 l14 12 l-14 12", sw=6)
    sprite(a, 610, 516, DEV, 1.75, "happy", None, "down", "up")
    sprite(a, 392, 492, STUDIO, 1.45, "happy", None, "up", "down")


def search(a):
    pine(a, 128, 452, .95)
    tree(a, 700, 450, .9)
    # Telescope on a tripod.
    a.p("M372 356 L300 506 M384 360 V520 M396 356 L470 506", sw=11)
    a.e(384, 354, 22, 17, GREY)
    a.open("rotate(-28 384 320)")
    a.box(294, 288, 150, 62, STUDIO[0], STUDIO[0], 6)
    a.shade("M296 330 H442 V348 H296 Z", STUDIO[1])
    a.r(294, 288, 150, 62, None, 6)
    a.r(440, 278, 118, 82, STUDIO[0], 6)
    a.shade("M443 334 H556 V358 H443 Z", STUDIO[1])
    a.r(440, 278, 118, 82, None, 6)
    a.r(552, 268, 26, 102, YELLOW, 6)
    a.r(262, 300, 34, 38, DARK, 4)
    a.r(322, 282, 18, 74, YELLOW, 4)
    a.close()
    sprite(a, 236, 512, STUDIO, 1.95, "wonder", None, "down", "up")
    # Star map.
    a.p("M496 494 L610 480 L634 516 L516 532 Z", WHITE)
    a.p("M528 512 L556 500 L582 508 L606 494", sw=3)
    for x, y in ((528, 512), (556, 500), (582, 508), (606, 494)):
        a.dot(x, y, 5)


def create(a):
    tree(a, 122, 452, .9)
    bush(a, 690, 462, 1)
    # A sketchbook as big as its authors, leaning on its own back cover.
    a.p("M520 200 L590 494 H556 L500 230 Z", WOOD_D)
    a.r(236, 176, 304, 312, STUDIO[1], 10)
    a.r(248, 186, 280, 292, WHITE, 4, 4)
    for y in range(206, 470, 32):
        a.p(f"M226 {y} h26", sw=6)
        a.e(256, y, 4, fill=DARK, sw=2)
    # The first idea: an island, as a sketch.
    a.p("M292 352 Q394 324 496 352 Q488 380 456 388 L430 420 L394 446 L362 416 L330 390 Q298 380 292 352 Z", STUDIO[0], 4)
    a.e(394, 352, 102, 17, GRASS, 4)
    a.p("M352 350 V306 H404 V350 Z", WHITE, 4)
    a.p("M342 308 L378 276 L414 308 Z", RED, 4)
    a.p("M448 350 v-22", sw=4)
    a.e(448, 314, 16, 18, "#23a045", 4)
    a.e(478, 228, 17, fill=YELLOW, sw=4)
    a.p("M286 216 h70 M286 232 h44 M300 268 q20 -16 38 -4 M330 258 l9 6 l-9 7", sw=3)
    # Pencils in the ground, taller than a sprite.
    for x, y, h, c, d in ((176, 500, 190, YELLOW, DEV[1]), (208, 516, 132, RED, GAMES[1])):
        a.box(x - 13, y - h + 34, 26, h - 34, c, d, 2, .35)
        a.p(f"M{x - 13} {y - h + 36} L{x} {y - h} L{x + 13} {y - h + 36} Z", "#f0cfa0")
        a.p(f"M{x - 5} {y - h + 14} L{x} {y - h} L{x + 5} {y - h + 14} Z", DARK, 3)
    sprite(a, 604, 514, STUDIO, 1.95, "wonder", None, "up", "down")
    sprite(a, 330, 524, DEV, 1.3, "happy", "paper")


def build(a):
    pine(a, 692, 450, .9)
    # Crane: mast, jib, and the next block on its rope.
    a.p("M176 496 L188 470 H252 L264 496 Z", GREY)
    a.p("M198 472 V176 H242 V472 Z", YELLOW)
    for y in range(176, 460, 42):
        a.p(f"M198 {y} L242 {y + 42} M242 {y} L198 {y + 42}", sw=4)
    a.p("M220 132 L130 176 M220 132 L540 176", sw=4)
    a.p("M118 172 H560 V194 H118 Z", YELLOW)
    a.box(118, 186, 52, 42, GREY, GREY_D, 3)
    a.p("M206 176 L220 130 L234 176 Z", YELLOW)
    a.r(244, 196, 46, 46, SKY, 4)
    a.p("M480 194 V246 M480 246 L450 272 M480 246 L510 272", sw=4)
    a.box(444, 270, 72, 62, ORANGE, "#c65f00", 5, .22)
    # What stands already.
    for x, y, c in ((336, 424, STUDIO), (412, 424, GAMES), (488, 424, RECORDS), (374, 352, FILMS)):
        a.box(x, y, 74, 70, c[0], c[1], 5, .22)
    a.r(434, 446, 28, 48, WOOD, 2, 4)
    a.r(354, 442, 28, 26, WHITE, 2, 4)
    a.p("M368 442 v26 M354 455 h28", sw=3)
    a.r(506, 442, 28, 26, WHITE, 2, 4)
    a.p("M520 442 v26 M506 455 h28", sw=3)
    a.p("M398 376 l22 12 l-22 12 z", WHITE, 4)
    sprite(a, 618, 512, DEV, 1.9, "happy", None, "up", "up")
    # Hard hat.
    a.p("M572 412 Q574 366 618 366 Q662 366 664 412 Z", ORANGE)
    a.p("M560 412 H676", sw=8)
    a.p("M618 368 V408", sw=5)
    sprite(a, 296, 520, STUDIO, 1.4, "wonder", "paper")


def inspire(a):
    lamp(a, 98, 468, .95)
    pine(a, 712, 452, .85)
    # A little theatre.
    a.r(196, 172, 408, 270, DARK, 8)
    a.r(214, 206, 372, 228, "#fff0b8", 2, 4)
    a.p("M400 206 L300 434 H500 Z", WHITE, 0) if not a.line else None
    a.p("M214 206 H300 Q292 330 246 434 H214 Z", RED)
    a.p("M586 206 H500 Q508 330 554 434 H586 Z", RED)
    a.p("M240 210 Q242 330 226 432 M270 210 Q268 330 238 432 M560 210 Q558 330 574 432 M530 210 Q532 330 562 432", sw=3)
    for i in range(6):
        x = 214 + i * 62
        a.p(f"M{x} 204 H{x + 62} Q{x + 31} 262 {x} 204 Z", GAMES[0])
    a.r(188, 164, 424, 42, YELLOW, 8)
    for i in range(9):
        a.e(214 + i * 46.5, 185, 7, fill=WHITE, sw=3)
    a.box(172, 430, 456, 58, WOOD, WOOD_D, 5, .06)
    a.p("M176 450 H624 M260 450 V486 M352 450 V486 M448 450 V486 M540 450 V486", sw=3)
    sprite(a, 400, 432, STUDIO, 1.9, "bliss", None, "up", "up")
    # The audience.
    for x, c, f, pr in ((236, GAMES, "happy", None), (330, RECORDS, "bliss", "headphones"), (560, FILMS, "wonder", None), (470, DEV, "happy", None)):
        sprite(a, x, 530, c, 1.25, f, pr, "up", "up")


def voice(a):
    tree(a, 128, 450, .95)
    lamp(a, 690, 462, 1.1)
    # A sofa for everyone on the voice channel.
    a.box(204, 316, 392, 132, STUDIO[0], STUDIO[1], 26, .1)
    a.p("M400 320 V420", sw=4)
    sprite(a, 306, 440, RECORDS, 1.75, "bliss", "headphones", "up", "out")
    sprite(a, 408, 440, GAMES, 1.75, "happy", None, "down", "down")
    sprite(a, 506, 440, DEV, 1.75, "wonder", "headphones", "out", "up")
    a.box(214, 428, 372, 56, STUDIO[0], STUDIO[1], 14, .08)
    a.p("M338 432 V482 M462 432 V482", sw=4)
    for x in (178, 566):
        a.box(x, 384, 58, 104, STUDIO[0], STUDIO[1], 22, .3)
    # Snacks and a microphone on a low table.
    a.p("M330 522 v16 M470 522 v16", sw=8)
    a.e(400, 512, 104, 20, WOOD)
    a.e(400, 506, 26, 7, DARK, 4)
    a.p("M400 504 V476", sw=6)
    a.r(386, 440, 28, 42, GREY, 14, 4)
    a.p("M386 456 h28 M386 466 h28", sw=3)
    a.p("M330 508 l-5 -24 h32 l-5 24 Z", RED, 4)
    a.p("M326 484 q-2 -12 8 -10 q6 -12 14 -2 q12 -2 8 12 z", WHITE, 3.5)
    a.r(452, 484, 20, 24, SKY, 3, 4)


def cinema(a):
    pine(a, 118, 454, .9)
    # A screen in the open air.
    a.p("M236 180 V500 M596 180 V488", sw=11)
    a.r(222, 160, 388, 232, DARK, 8)
    a.r(236, 174, 360, 204, "#ffd9a8", 3, 4)
    a.e(416, 306, 58, fill=ORANGE, sw=4)
    a.p("M238 318 Q300 292 356 316 T476 314 T594 308 V376 H238 Z", SKY, 4)
    a.p("M400 330 h120 l-18 26 h-84 z", WOOD, 4)
    a.p("M456 328 V244 M456 248 L508 318 H456 Z M448 262 L414 318 H448 Z", WHITE, 4)
    a.p("M262 344 h40 M330 360 h44 M540 340 h30", sw=3)
    # Projector.
    a.p("M640 430 L610 520 M640 430 L672 520 M640 430 V508", sw=8)
    a.box(596, 372, 92, 60, FILMS[0], FILMS[1], 8)
    a.e(618, 352, 24, fill=GREY)
    a.e(618, 352, 7, fill=DARK, sw=3)
    a.e(668, 350, 24, fill=GREY)
    a.e(668, 350, 7, fill=DARK, sw=3)
    a.p("M596 388 L570 378 V424 L596 414 Z", DARK)
    # The front row, and a bucket of popcorn.
    sprite(a, 320, 512, FILMS, 1.75, "happy", None, "down", "out")
    sprite(a, 504, 514, STUDIO, 1.7, "wonder", None, "up", "down")
    a.p("M386 528 L376 462 H440 L430 528 Z", WHITE)
    a.p("M394 464 l5 62 M422 464 l-5 62", RED, 9 if not a.line else 4)
    a.p("M374 462 q-6 -18 12 -18 q6 -16 20 -6 q16 -8 20 8 q18 0 14 16 z", YELLOW)
    # Clapperboard.
    a.r(182, 490, 62, 42, DARK, 3)
    a.p("M182 490 L178 476 L238 462 L242 476 Z", WHITE, 4)
    a.p("M194 472 l8 12 M212 468 l8 12", sw=5)

def welcome(a):
    pine(a, 112, 456, 1)
    tree(a, 704, 452, 1)
    # The city gate, open, with flags on both towers.
    for x in (214, 502):
        a.box(x, 212, 84, 280, WHITE, WHITE_D, 4, .22)
        a.p(f"M{x - 8} 212 V184 H{x + 12} V198 H{x + 32} V184 H{x + 52} V198 H{x + 72} V184 H{x + 92} V212 Z", GREY)
        a.r(x + 28, 246, 28, 42, "#fff0b8", 14, 4)
        a.p(f"M{x + 42} 246 V288 M{x + 28} 268 h28", sw=3)
        for bx, by in ((12, 320), (44, 346), (14, 400), (46, 440)):
            a.p(f"M{x + bx} {by} h18", sw=3)
        a.p(f"M{x + 42} 184 V136", sw=5)
    a.p("M256 138 h46 l-12 13 l12 13 h-46 Z", STUDIO[0], 4)
    a.p("M544 138 h46 l-12 13 l12 13 h-46 Z", RECORDS[0], 4)
    a.p("M298 270 Q400 206 502 270 V314 Q400 246 298 314 Z", YELLOW)
    # Bunting under the arch.
    a.p("M298 314 Q400 344 502 314", sw=3)
    for x, y, c in ((318, 321, GAMES[0]), (352, 327, STUDIO[0]), (387, 329, RECORDS[0]), (422, 328, FILMS[0]), (457, 323, ORANGE)):
        a.p(f"M{x} {y} h22 l-11 18 z", c, 3.5)
    # The road in, and the ones who wave.
    a.p("M346 484 H454 L500 546 Q400 560 300 546 Z", "#e8d3a8")
    a.p("M372 504 h20 M418 518 h22 M352 532 h24", sw=3)
    sprite(a, 262, 524, GAMES, 1.7, "happy", None, "up", "down")
    sprite(a, 400, 516, STUDIO, 1.95, "happy", None, "up", "up")
    sprite(a, 540, 524, DEV, 1.7, "bliss", None, "down", "up")


def feedback(a):
    pine(a, 118, 456, 1)
    bush(a, 690, 470, 1.1)
    # A big magnifying glass with a beetle under it.
    a.open("rotate(-42 436 318)")
    a.box(422, 430, 28, 126, YELLOW, ORANGE, 10, .3)
    a.close()
    a.e(436, 318, 118, None, GREY)
    a.e(436, 318, 98, None, "#dff6f6")
    for y, bend in ((292, -16), (322, 0), (352, 16)):
        a.p(f"M392 {y} l-26 {bend} M480 {y} l26 {bend}", sw=5)
    a.e(436, 326, 48, 56, GAMES[0])
    a.p("M396 294 Q436 236 476 294 Q436 312 396 294 Z", DARK)
    a.p("M436 304 V382", sw=4)
    for x, y in ((414, 324), (458, 324), (418, 354), (454, 354)):
        a.dot(x, y, 7)
    a.p("M420 262 q-6 -20 -22 -22 M452 262 q6 -20 22 -22", sw=4)
    sprite(a, 256, 522, GAMES, 2.05, "wonder", None, "down", "up")
    sprite(a, 632, 530, STUDIO, 1.6, "happy", None, "up", "down")


# Add new scenes at the end: the place in the list seeds the grass and stones,
# and templates that are being painted must not change.
SCENES = {
    "music": (RECORDS, music, "Muzyka"),
    "podcasts": (RECORDS, podcasts, "Podcasty"),
    "beats": (RECORDS, beats, "Beaty"),
    "plugins": (RECORDS, plugins, "Wtyczki"),
    "library": (GAMES, library, "Biblioteka gier"),
    "games-about": (GAMES, games_about, "O grach"),
    "tools": (DEV, tools, "Narzędzia"),
    "dev-about": (DEV, dev_about, "O nas (Dev)"),
    "community": (STUDIO, community, "Społeczność"),
    "journal": (STUDIO, journal, "Journal"),
    "collaborate": (STUDIO, collaborate, "Współpraca"),
    "contact": (STUDIO, contact, "Kontakt"),
    "download": (STUDIO, download, "Pobierz aplikację"),
    "recruitment": (DEV, recruitment, "Rekrutacja"),
    "search": (STUDIO, search, "Szukaj"),
    "create": (STUDIO, create, "Create"),
    "build": (STUDIO, build, "Build"),
    "inspire": (STUDIO, inspire, "Inspire"),
    "voice": (RECORDS, voice, "Discord"),
    "cinema": (FILMS, cinema, "Films"),
    "welcome": (STUDIO, welcome, "Logowanie"),
    "feedback": (GAMES, feedback, "Zgłoszenia w grze"),
}


def main():
    for folder, line in ((FLAT, False), (LINE, True)):
        folder.mkdir(parents=True, exist_ok=True)
        for i, (name, (colour, draw, title)) in enumerate(SCENES.items()):
            a = Art(line)
            island(a, colour, i)
            rim(a, i + 40)
            draw(a)
            size = "" if not line else f' width="{W * 2}" height="{H * 2}"'
            (folder / f"scene-{name}.svg").write_text(
                f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 {TOP} {W} {H}"{size}>\n<title>{title}</title>\n' + "\n".join(a.out) + "\n</svg>\n"
            )
    print(f"{len(SCENES)} scenes")


if __name__ == "__main__":
    main()
