# Honeycomb of sprites: a seamless background tile (hex cells, one sprite in
# each, department colours). Light and dark tile, texture baked into the image
# so the page needs no CSS filters (cheap on phones).
#
#   python3 scripts/art/honeycomb.py svg            -> /tmp/honeycomb-{light,dark}.svg
#   node scripts/art/render-svg.mjs /tmp/honeycomb-light.svg /tmp/honeycomb-dark.svg
#   python3 scripts/art/honeycomb.py texture        -> public/art/color/honeycomb-{light,dark}.webp
#
# The glow behind the text is plain CSS (.honeycomb-bg in globals.css).
import sys, os, re, math, random
import numpy as np
from PIL import Image, ImageFilter
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'public', 'art', 'color')
W, H, STEP = 96, 108, 81          # hex cell width/height, row step (pointy-top)
COLS, PAIRS = 8, 3                 # tile = 8 cells x 6 rows -> 768 x 486, repeats seamlessly
TW, TH = W*COLS, STEP*2*PAIRS
LINE = "#2b1d32"
# (body, shade) per department, palette 'TSS Colorful Universe'
COL = {"studio":("#1bbdbd","#148f8f"),"games":("#dc3545","#a8263a"),"records":("#ad83f8","#8a5fe0"),
       "dev":("#ffcb2f","#e0a400"),"films":("#3f9d4a","#2d7a37")}
KINDS = list(COL)
rnd = random.Random(7)
grid = {(c,r):(rnd.choice(KINDS), rnd.choice(["smile","oh","happy","smile","calm"]), rnd.random()<0.45) for c in range(COLS) for r in range(PAIRS*2)}

def j(v, a=1.2): return v + rnd.uniform(-a, a)   # hand wobble
def hexpath(cx, cy, s=1.0):
    pts=[]
    for k in range(6):
        ang = math.radians(60*k-90)
        pts.append((cx+math.cos(ang)*W/2/math.cos(math.radians(30))*s*0.97, cy+math.sin(ang)*H/2*s))
    # rounded corners with quadratic curves
    d=""
    for i in range(6):
        p0,p1,p2=pts[i-1],pts[i],pts[(i+1)%6]
        a=(p1[0]+(p0[0]-p1[0])*0.16, p1[1]+(p0[1]-p1[1])*0.16)
        b=(p1[0]+(p2[0]-p1[0])*0.16, p1[1]+(p2[1]-p1[1])*0.16)
        d += ("M" if i==0 else "L")+f"{j(a[0]):.1f} {j(a[1]):.1f} Q{p1[0]:.1f} {p1[1]:.1f} {j(b[0]):.1f} {j(b[1]):.1f} "
    return d+"Z"

def face(expr, sc):
    o=[]
    if expr=="happy":
        o.append(f'<path d="M-13 -42 q4 -5 8 0 M5 -42 q4 -5 8 0" fill="none" stroke="{LINE}" stroke-width="{2.6}" stroke-linecap="round"/>')
    else:
        r = 4.2 if expr=="oh" else 3.6
        o.append(f'<circle cx="-9" cy="-42" r="{r}" fill="{LINE}"/><circle cx="9" cy="-42" r="{r}" fill="{LINE}"/>')
        o.append('<circle cx="-7.8" cy="-43.4" r="1.1" fill="#fff"/><circle cx="10.2" cy="-43.4" r="1.1" fill="#fff"/>')
    if expr=="oh": o.append(f'<ellipse cx="0" cy="-31" rx="2.6" ry="3.4" fill="{LINE}"/>')
    elif expr=="calm": o.append(f'<path d="M-4 -31 h8" stroke="{LINE}" stroke-width="2.2" stroke-linecap="round"/>')
    else: o.append(f'<path d="M-6 -32 q6 6 12 0" fill="none" stroke="{LINE}" stroke-width="2.2" stroke-linecap="round"/>')
    o.append(f'<path d="M-18 -36 q-3 2 -2 5 M18 -36 q3 2 2 5" fill="none" stroke="{LINE}" stroke-width="1.8" stroke-linecap="round" opacity=".7"/>')
    return "".join(o)

def accessory(kind, fill):
    s=f'stroke="{LINE}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"'
    if kind=="records": return f'<path d="M-30 -44 Q-30 -82 0 -82 Q30 -82 30 -44" fill="none" stroke="{LINE}" stroke-width="3.4" stroke-linecap="round"/><rect x="-36" y="-50" width="10" height="18" rx="4" fill="#f7f4ee" {s}/><rect x="26" y="-50" width="10" height="18" rx="4" fill="#f7f4ee" {s}/>'
    if kind=="games": return f'<rect x="-20" y="-22" width="40" height="16" rx="8" fill="#f7f4ee" {s}/><path d="M-13 -14 h7 M-9.5 -17.5 v7" fill="none" {s}/><circle cx="8" cy="-16" r="2" fill="{LINE}"/><circle cx="13" cy="-12" r="2" fill="{LINE}"/>'
    if kind=="dev": return f'<rect x="-18" y="-24" width="36" height="19" rx="3" fill="#f7f4ee" {s}/><path d="M-23 -4 h46" fill="none" {s}/><path d="M-7 -18 l-4 3.5 l4 3.5 M7 -18 l4 3.5 l-4 3.5" fill="none" stroke="{LINE}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>'
    if kind=="studio": return f'<path d="M26 -20 l16 -26" fill="none" stroke="{LINE}" stroke-width="3.4" stroke-linecap="round"/><path d="M40 -44 q6 -10 10 -6 q2 6 -8 10 z" fill="{COL["games"][0]}" {s}/>'
    if kind=="films": return f'<rect x="-17" y="-86" width="34" height="9" rx="2" fill="{LINE}" transform="rotate(-8)"/><path d="M-11 -86 l4 9 M-1 -86 l4 9 M9 -86 l4 9" stroke="#f7f4ee" stroke-width="2" transform="rotate(-8)"/>'
    return ""

def sprite_a(kind, expr, acc):
    b,sh=COL[kind]; s=f'stroke="{LINE}" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"'
    return (f'<ellipse cx="-12" cy="-3" rx="10" ry="5" fill="{sh}" {s}/><ellipse cx="12" cy="-3" rx="10" ry="5" fill="{sh}" {s}/>'
      f'<path d="M-27 -30 q-12 2 -14 10" fill="none" {s}/><path d="M27 -30 q12 2 14 10" fill="none" {s}/>'
      f'<path d="M-28 -16 Q-32 -56 0 -74 Q32 -56 28 -16 Q24 -4 0 -4 Q-24 -4 -28 -16 Z" fill="{b}"/>'
      f'<path d="M6 -6 Q24 -6 27 -18 Q30 -40 22 -52 Q24 -22 6 -6 Z" fill="{sh}" opacity=".75"/>'
      f'<path d="M-28 -16 Q-32 -56 0 -74 Q32 -56 28 -16 Q24 -4 0 -4 Q-24 -4 -28 -16 Z" fill="none" stroke="{LINE}" stroke-width="3.2" stroke-linejoin="round"/>'
      f'<path d="M-6 -74 q4 -10 12 -8" fill="none" stroke="{LINE}" stroke-width="2.4" stroke-linecap="round"/>'
      + face(expr,1) + (accessory(kind,b) if acc else ""))

def sticker(svg):
    """Same shapes, paper-coloured and 3 px wider: an outline behind the line art."""
    svg = re.sub(r'stroke-width="([\d.]+)"', lambda m: f'stroke-width="{float(m[1]) + 3}"', svg)
    return re.sub(r'(fill|stroke)="#[0-9a-f]{6}"', r'\1="#f7f4ee"', svg)

def tile_svg(dark):
    parts=[]
    for c in range(-1, COLS+1):
        for r in range(-1, PAIRS*2+1):
            key=(c%COLS, r%(PAIRS*2)); kind,expr,acc = grid[key]
            cx = c*W + (W/2 if r%2 else 0) + W/2; cy = r*STEP + H/2
            b = COL[kind][0]
            rnd.seed(hash(key)*31+5)   # same wobble on wrapped copies -> seamless
            edge = "#f7f4ee" if dark else LINE
            cell = f'<path d="{hexpath(cx,cy,0.93)}" fill="{b}" fill-opacity="{.16 if dark else .22}" stroke="{edge}" stroke-width="2.4" stroke-opacity="{.22 if dark else .55}"/>'
            body = sprite_a(kind, expr, acc)
            if dark:  # plum lines vanish on dark cells: a paper-coloured sticker edge behind them
                body = sticker(body) + body
            spr = f'<g transform="translate({cx:.1f} {cy+34:.1f}) scale(0.78)">{body}</g>'
            parts.append(cell+spr)
    bg = "#141416" if dark else "#f7f4ee"
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {TW} {TH}" width="{TW}" height="{TH}"><rect width="{TW}" height="{TH}" fill="{bg}"/>{"".join(parts)}</svg>'

def texture(src, dst):
    """Seamless paper grain (wrap-around blur keeps the tile edges matching)."""
    a = np.asarray(Image.open(src).convert("RGB")).astype(float); H, W = a.shape[:2]
    rng = np.random.default_rng(3)
    def wrapblur(n, r):
        big = Image.fromarray(np.tile(n, (3, 3)).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r))
        return np.asarray(big).astype(float)[H:2*H, W:2*W]
    fine = rng.normal(128, 40, (H, W)).clip(0, 255)
    blot = wrapblur(rng.normal(128, 90, (H, W)).clip(0, 255), 6)
    t = 1 + (fine - 128) / 128 * 0.04 + (blot - 128) / 128 * 0.07
    lum = a.mean(2) / 255; k = np.clip((lum - 0.15) / 0.25, 0, 1)   # lines stay clean
    a *= (1 + (t - 1) * k)[..., None]
    Image.fromarray(a.clip(0, 255).astype(np.uint8)).save(dst, "WEBP", quality=80, method=6)

if __name__ == "__main__":
    for name, dark in (("light", False), ("dark", True)):
        if sys.argv[1:] == ["svg"]:
            open(f"/tmp/honeycomb-{name}.svg", "w").write(tile_svg(dark))
        elif sys.argv[1:] == ["texture"]:
            texture(f"/tmp/honeycomb-{name}.png", os.path.join(OUT, f"honeycomb-{name}.webp"))
        else:
            sys.exit("usage: honeycomb.py svg|texture")
