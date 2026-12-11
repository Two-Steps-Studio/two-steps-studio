# Line-art generator: black strokes on white, meant as a base for hand
# retouching and colouring. Shared pieces keep every island and sprite in
# one visual family.
import math, os
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'public', 'art', 'lineart')
S = 'fill="#fff" stroke="#111" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"'
T = 'fill="none" stroke="#111" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"'

def svg(w, h, body, title):
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" width="{w}" height="{h}">\n<title>{title}</title>\n{body}\n</svg>\n'

def g(dx, dy, body, s=1):
    return f'<g transform="translate({dx} {dy}) scale({s})">{body}</g>'

def island_base(w=320):
    """Floating rock: grassy top edge, rocky underside tapering to a point,
    with strata lines and two hanging roots. Origin = top-left of the top."""
    h = w * 0.55
    c = w / 2
    top = f'M0 20 Q{w*0.25} 0 {c} 6 Q{w*0.75} 0 {w} 20'
    under = (f'Q{w*0.95} 60 {w*0.82} 80 Q{w*0.72} 120 {w*0.6} {h-20} '
             f'Q{c} {h+10} {w*0.42} {h-25} Q{w*0.28} 110 {w*0.18} 80 Q{w*0.04} 60 0 20 Z')
    body = f'<path d="{top} {under}" {S}/>'
    # grass lip
    body += f'<path d="M4 24 Q{w*0.25} 34 {c} 28 Q{w*0.75} 36 {w-4} 24" {T}/>'
    for i in range(9):
        x = 18 + i * (w - 36) / 8
        body += f'<path d="M{x:.0f} {27+ (i%2)*3} l3 7 l3 -7" {T}/>'
    # strata
    body += f'<path d="M{w*0.16} 62 Q{c} 78 {w*0.84} 62" {T}/>'
    body += f'<path d="M{w*0.28} 100 Q{c} 112 {w*0.7} 98" {T}/>'
    body += f'<path d="M{w*0.42} {h-48} Q{c} {h-40} {w*0.57} {h-50}" {T}/>'
    # roots
    body += f'<path d="M{w*0.3} 92 q-6 22 4 34 q6 8 -2 18" {T}/>'
    body += f'<path d="M{w*0.74} 84 q8 18 -2 30" {T}/>'
    # pebbles
    body += f'<circle cx="{w*0.36}" cy="74" r="4" {T}/><circle cx="{w*0.64}" cy="118" r="3" {T}/>'
    return body

def cloud(x, y, s=1):
    return g(x, y, f'<path d="M0 30 Q0 12 18 14 Q24 0 42 4 Q58 -4 66 12 Q84 10 84 28 Q84 40 70 40 L12 40 Q0 40 0 30 Z" {S}/>', s)

def tree(x, y, s=1):
    return g(x, y, f'<path d="M0 0 L0 -26" {S}/><path d="M-16 -24 Q-22 -46 -4 -50 Q2 -66 16 -54 Q30 -50 22 -32 Q24 -20 8 -22 Q-2 -14 -16 -24 Z" {S}/>', s)

def sprite(x, y, s=1, acc='', face='happy', flip=False):
    """The TSS sprite: a soft drop-shaped body on two little feet (the
    'two steps'), round eyes, tiny arms. acc = accessory markup drawn on
    top, in sprite coordinates (body is ~60 wide, feet at y=0)."""
    b = ''
    b += f'<ellipse cx="-12" cy="-3" rx="10" ry="5" {S}/><ellipse cx="12" cy="-3" rx="10" ry="5" {S}/>'
    b += f'<path d="M-28 -16 Q-32 -56 0 -74 Q32 -56 28 -16 Q24 -4 0 -4 Q-24 -4 -28 -16 Z" {S}/>'
    b += f'<path d="M-6 -74 q4 -10 12 -8" {T}/>'  # little sprout
    b += f'<path d="M-27 -30 q-12 2 -14 10" {S}/><path d="M27 -30 q12 2 14 10" {S}/>'
    if face == 'happy':
        b += '<circle cx="-9" cy="-42" r="3.5" fill="#111"/><circle cx="9" cy="-42" r="3.5" fill="#111"/>'
        b += f'<path d="M-6 -32 q6 6 12 0" {T}/>'
    elif face == 'wonder':
        b += '<circle cx="-9" cy="-42" r="4.5" fill="#111"/><circle cx="9" cy="-42" r="4.5" fill="#111"/>'
        b += f'<ellipse cx="0" cy="-30" rx="3" ry="4" {T}/>'
    elif face == 'sleepy':
        b += f'<path d="M-13 -42 q4 3 8 0" {T}/><path d="M5 -42 q4 3 8 0" {T}/>'
        b += f'<path d="M-4 -31 q4 2 8 0" {T}/>'
    elif face == 'sad':
        b += '<circle cx="-9" cy="-42" r="3.5" fill="#111"/><circle cx="9" cy="-42" r="3.5" fill="#111"/>'
        b += f'<path d="M-6 -29 q6 -5 12 0" {T}/><path d="M13 -38 q2 5 0 7" {T}/>'
    b += f'<path d="M-18 -36 q-3 2 -2 5 M18 -36 q3 2 2 5" {T}/>'  # cheeks
    b += acc
    t = f'translate({x} {y}) scale({-s if flip else s} {s})'
    return f'<g transform="{t}">{b}</g>'

ACC = {
  'games': f'<rect x="-22" y="-22" width="44" height="18" rx="9" {S}/><path d="M-14 -13 h8 M-10 -17 v8" {T}/><circle cx="9" cy="-15" r="2.2" fill="#111"/><circle cx="15" cy="-11" r="2.2" fill="#111"/>',
  'records': f'<path d="M-30 -44 Q-30 -82 0 -82 Q30 -82 30 -44" fill="none" stroke="#111" stroke-width="4" stroke-linecap="round"/><rect x="-36" y="-50" width="10" height="18" rx="4" {S}/><rect x="26" y="-50" width="10" height="18" rx="4" {S}/>',
  'dev': f'<rect x="-20" y="-24" width="40" height="22" rx="3" {S}/><path d="M-26 -2 h52" {S}/><path d="M-8 -17 l-5 4 l5 4 M8 -17 l5 4 l-5 4" {T}/>',
  'studio': f'<path d="M26 -20 l20 -30" fill="none" stroke="#111" stroke-width="4" stroke-linecap="round"/><path d="M44 -47 q6 -10 10 -6 q2 6 -8 10 z" {S}/>',
  'films': f'<rect x="12" y="-28" width="30" height="20" rx="2" {S}/><path d="M12 -22 h30 M18 -28 l-3 6 M26 -28 l-3 6 M34 -28 l-3 6 M42 -28 l-3 6" {T}/><path d="M12 -29 L42 -38 L40 -44 L11 -35 Z" {S}/><path d="M19 -31 l-2 -6 M27 -33 l-2 -6 M35 -36 l-2 -6" {T}/>',
}

def landmark(kind, w):
    c = w / 2
    if kind == 'games':  # arcade cabinet + castle tower
        b = f'<path d="M{c-70} 20 v-70 l10 -10 h28 l10 10 v70" {S}/>'
        for i in range(4):
            b += f'<rect x="{c-70+i*12}" y="-72" width="8" height="10" {S}/>'
        b += f'<rect x="{c-62}" y="-36" width="14" height="22" rx="7" {S}/>'
        b += f'<path d="M{c+10} 22 v-78 h46 v78" {S}/><rect x="{c+16}" y="-50" width="34" height="26" rx="3" {S}/>'
        b += f'<path d="M{c+10} -10 h46" {S}/><circle cx="{c+26}" cy="2" r="3" {S}/><path d="M{c+38} 6 v-10" {T}/><circle cx="{c+38}" cy="-6" r="3" {S}/>'
        b += f'<path d="M{c+24} -42 l6 8 l6 -8 l6 8" {T}/>'
        b += f'<path d="M{c-56} -84 v-22 l16 6 l-16 6" {S}/>'
    elif kind == 'records':  # big vinyl on a stand + notes
        b = f'<path d="M{c-30} 22 l14 -40 h32 l14 40" {S}/>'
        b += f'<circle cx="{c}" cy="-60" r="52" {S}/><circle cx="{c}" cy="-60" r="40" {T}/><circle cx="{c}" cy="-60" r="28" {T}/><circle cx="{c}" cy="-60" r="14" {S}/><circle cx="{c}" cy="-60" r="3" fill="#111"/>'
        b += f'<path d="M{c+70} -100 v-30 l18 -6 v30" {T}/><ellipse cx="{c+65}" cy="-100" rx="7" ry="5" {S}/><ellipse cx="{c+83}" cy="-106" rx="7" ry="5" {S}/>'
        b += f'<path d="M{c-84} -70 v-26" {T}/><ellipse cx="{c-89}" cy="-70" rx="7" ry="5" {S}/><path d="M{c-84} -96 q10 4 8 14" {T}/>'
    elif kind == 'dev':  # workshop tower with gear and antenna
        b = f'<path d="M{c-34} 22 v-90 l34 -26 l34 26 v90" {S}/>'
        b += f'<path d="M{c} -94 v-34" {T}/><circle cx="{c}" cy="-132" r="5" {S}/><path d="M{c-14} -138 q14 -14 28 0 M{c-22} -144 q22 -22 44 0" {T}/>'
        b += f'<rect x="{c-16}" y="-50" width="32" height="26" rx="3" {S}/><path d="M{c} -50 v26 M{c-16} -37 h32" {T}/>'
        b += f'<path d="M{c-10} 22 v-26 q10 -10 20 0 v26" {S}/>'
        gx, gy = c + 62, -40
        teeth = ''.join(f'<rect x="{gx-5:.1f}" y="{gy-30:.1f}" width="10" height="12" rx="2" transform="rotate({a} {gx} {gy})" {S}/>' for a in range(0, 360, 45))
        b += teeth + f'<circle cx="{gx}" cy="{gy}" r="22" {S}/><circle cx="{gx}" cy="{gy}" r="8" {S}/>'
    else:  # studio: cosy house with a footprint flag (the TSS mark)
        b = f'<path d="M{c-50} 22 v-56 l50 -40 l50 40 v56" {S}/>'
        b += f'<path d="M{c-60} -30 l60 -48 l60 48" {S}/>'
        b += f'<path d="M{c-12} 22 v-34 h24 v34" {S}/><rect x="{c+20}" y="-22" width="20" height="18" rx="2" {S}/><path d="M{c+30} -22 v18" {T}/>'
        b += f'<path d="M{c-30} -50 v-20 h12 v8" {S}/>'
        b += f'<path d="M{c} -78 v-46" {S}/><path d="M{c} -124 h40 l-8 10 l8 10 h-40" {S}/>'
        b += f'<ellipse cx="{c+14}" cy="-114" rx="4" ry="6" {T}/><ellipse cx="{c+25}" cy="-112" rx="4" ry="6" {T}/>'
        b += f'<path d="M{c-38} -40 q-10 -18 4 -24" {T}/>'
    return b

def island(kind, w=320):
    return island_base(w) + g(0, 4, landmark(kind, w)) + tree(36, 26, 0.7) + tree(w - 30, 24, 0.55)

os.makedirs(OUT, exist_ok=True)
files = {}
for kind in ['games', 'records', 'dev', 'studio']:
    body = g(40, 160, island(kind)) + sprite(120, 186, 0.55, ACC[kind])
    files[f'island-{kind}.svg'] = svg(400, 370, body, f'Wyspa {kind} - line art')

faces = ['happy', 'wonder', 'sleepy', 'sad']
for kind in ['games', 'records', 'dev', 'studio', 'films']:
    body = ''.join(g(80 + i * 140, 0, sprite(0, 170, 1.3, ACC[kind], f)) for i, f in enumerate(faces))
    files[f'sprite-{kind}.svg'] = svg(600, 190, body, f'Duszek {kind} - ekspresje')
files['sprite-base.svg'] = svg(600, 190, ''.join(g(80 + i * 140, 0, sprite(0, 170, 1.3, '', f)) for i, f in enumerate(faces)), 'Duszek bazowy - ekspresje')

# Hero: the archipelago
hero = cloud(60, 60, 1.2) + cloud(980, 40, 1.4) + cloud(560, 20, 0.9) + cloud(1300, 140, 1)
hero += f'<path d="M0 630 Q200 600 400 630 T800 630 T1200 630 T1600 630" {T}/><path d="M0 655 Q200 625 400 655 T800 655 T1200 655 T1600 655" {T}/>'
pos = [('studio', 560, 200, 1.5), ('games', 120, 300, 1.05), ('records', 1080, 280, 1.1), ('dev', 860, 420, 0.8)]
for kind, x, y, s in pos:
    hero += g(x, y, island(kind), s)
# sprites stand on the islands' grass (top surface ~ y + 24*s)
hero += sprite(560 + 400 * 1.5 / 2 + 115, 200 + 26 * 1.5, 1.0, ACC['studio'], 'happy')
hero += sprite(120 + 62 * 1.05, 300 + 26 * 1.05, 0.75, ACC['games'], 'wonder')
hero += sprite(1080 + 72 * 1.1, 280 + 26 * 1.1, 0.75, ACC['records'], 'happy')
hero += sprite(860 + 250 * 0.8, 420 + 26 * 0.8, 0.6, ACC['dev'], 'happy', True)
files['hero-archipelago.svg'] = svg(1600, 680, hero, 'Scena hero - archipelag TSS')

# Empty states and 404
files['empty-nothing-here.svg'] = svg(400, 300, cloud(40, 40) + cloud(260, 70, 0.8) + sprite(200, 250, 1.4, '', 'wonder') + f'<path d="M150 260 h100" {T}/>' + f'<path d="M280 120 q10 -20 20 0 q-4 14 -10 18 M290 150 v2" {T}/>', 'Pusty stan - nic tu nie ma')
files['empty-no-results.svg'] = svg(400, 300, sprite(170, 250, 1.4, '', 'sad') + f'<circle cx="290" cy="150" r="32" {S}/><path d="M313 173 l34 34" fill="none" stroke="#111" stroke-width="6" stroke-linecap="round"/>', 'Pusty stan - brak wyników')
files['empty-offline.svg'] = svg(400, 300, cloud(130, 30, 1.6) + f'<path d="M200 100 l-14 26 h18 l-12 26" {T}/>' + sprite(200, 270, 1.4, '', 'sleepy'), 'Pusty stan - brak połączenia')
files['not-found-404.svg'] = svg(600, 400, cloud(60, 60) + g(120, 170, island_base(360)) + sprite(300, 196, 1.3, '', 'wonder') + f'<text x="440" y="130" font-family="sans-serif" font-size="72" font-weight="800" fill="#fff" stroke="#111" stroke-width="3">404</text>', '404 - zagubiona wyspa')

for name, content in files.items():
    open(os.path.join(OUT, name), 'w').write(content)
print(len(files), 'files')

# ---------------------------------------------------------------------------
# Dense pass (2026-12-08, owner: "a lot has to happen"). Everything below
# layers detail on top of the base shapes above and overwrites the files.
import random
R = random.Random(7)
D = 'fill="none" stroke="#111" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"'

def hatch(x, y, w, h, n=6, ang=0.6):
    return ''.join(f'<path d="M{x+i*w/n:.1f} {y} l{h*ang:.1f} {h}" {D}/>' for i in range(n))

def crystal(x, y, s=1):
    return g(x, y, f'<path d="M0 0 l-6 -14 l6 -10 l6 10 z" {S}/><path d="M0 0 v-24" {D}/><path d="M-9 2 l-6 -9 l4 -7 l5 7 z" {S}/>', s)

def eyes_in_cave(x, y):
    return f'<path d="M{x-14} {y} q14 -22 28 0 z" fill="#111"/><circle cx="{x-4}" cy="{y-6}" r="2.2" fill="#fff"/><circle cx="{x+4}" cy="{y-6}" r="2.2" fill="#fff"/>'

def swirl(x, y, r, turns=2.2):
    pts = []
    for i in range(60):
        t = i / 59 * turns * 2 * math.pi
        rr = r * (1 - i / 70)
        pts.append(f'{x + rr*math.cos(t):.1f} {y + rr*math.sin(t):.1f}')
    return f'<path d="M{" L".join(pts)}" {D}/>'

def sparkle(x, y, s=6):
    return f'<path d="M{x} {y-s} q1 {s-1} {s} {s} q{-s+1} 1 {-s} {s} q-1 {-s+1} {-s} {-s} q{s-1} -1 {s} {-s} z" {S} stroke-width="1.5"/>'

def note(x, y, s=1):
    return g(x, y, f'<path d="M6 0 v-20 l10 -3 v18" {D}/><ellipse cx="2" cy="0" rx="5" ry="3.5" {S}/><ellipse cx="12" cy="-5" rx="5" ry="3.5" {S}/>', s)

def bird(x, y, s=1):
    return g(x, y, f'<path d="M-10 0 q5 -7 10 0 q5 -7 10 0" {T}/>', s)

def fish(x, y, s=1):
    return g(x, y, f'<path d="M0 0 q14 -12 28 0 q-14 12 -28 0 z" {S}/><path d="M28 0 l10 -8 v16 z" {S}/><circle cx="8" cy="-2" r="1.6" fill="#111"/><path d="M14 -6 q3 6 0 12" {D}/>', s)

def waterfall(x, y, h):
    return ''.join(f'<path d="M{x+i*5} {y} q{(-1)**i*3} {h/2} 0 {h}" {D}/>' for i in range(4)) + f'<path d="M{x-6} {y+h} q10 8 26 0" {D}/>'

def balloon(x, y, s=1):
    b = f'<path d="M0 0 q-34 -10 -30 -46 q4 -30 30 -30 q26 0 30 30 q4 36 -30 46 z" {S}/>'
    b += f'<path d="M0 0 q-14 -30 0 -76 M0 0 q14 -30 0 -76 M-29 -40 q29 10 58 0" {D}/>'
    b += f'<path d="M-8 2 l-4 18 M8 2 l4 18" {D}/><rect x="-14" y="20" width="28" height="16" rx="3" {S}/>' + hatch(-12, 22, 24, 12, 5, 0.3)
    return g(x, y, b, s)

def kite(x, y, s=1):
    return g(x, y, f'<path d="M0 -24 l16 18 l-16 30 l-16 -30 z" {S}/><path d="M0 -24 v48 M-16 -6 h32" {D}/><path d="M0 24 q10 20 -6 40 q-14 20 4 40" {D}/>', s)

def bridge(x1, y1, x2, y2, sag=40):
    mx, my = (x1 + x2) / 2, (y1 + y2) / 2 + sag
    b = f'<path d="M{x1} {y1} Q{mx} {my} {x2} {y2}" {T}/><path d="M{x1} {y1-18} Q{mx} {my-18} {x2} {y2-18}" {D}/>'
    for i in range(1, 14):
        t = i / 14
        px = (1-t)**2*x1 + 2*(1-t)*t*mx + t*t*x2; py = (1-t)**2*y1 + 2*(1-t)*t*my + t*t*y2
        b += f'<path d="M{px:.1f} {py:.1f} v-18" {D}/><path d="M{px-4:.1f} {py:.1f} h8" {T}/>'
    return b

def island_dense(kind, w=320):
    b = island_base(w)
    h = w * 0.55
    # underside: crystals, cave with eyes, cross-hatch, fossil swirl
    b += crystal(w*0.34, 70, 0.9) + crystal(w*0.62, 92, 0.7) + crystal(w*0.5, h-30, 0.6)
    b += eyes_in_cave(w*0.48, 98)
    b += hatch(w*0.2, 66, w*0.12, 14, 4) + hatch(w*0.66, 70, w*0.12, 14, 4)
    b += swirl(w*0.7, 110, 9) + swirl(w*0.3, 116, 7)
    b += waterfall(w*0.9, 40, 70) if kind in ('studio', 'records') else ''
    b += g(0, 4, landmark(kind, w))
    b += tree(36, 26, 0.7) + tree(w - 30, 24, 0.55) + tree(w*0.2, 28, 0.45)
    c = w / 2
    props = {
      'games': (f'<rect x="{c-110}" y="6" width="18" height="18" rx="3" {S}/><circle cx="{c-105}" cy="11" r="1.8" fill="#111"/><circle cx="{c-97}" cy="19" r="1.8" fill="#111"/>'
                f'<path d="M{c+70} 24 v-26 h22 v26" {S}/><path d="M{c+74} -2 q7 -16 14 0" {S}/><path d="M{c+76} 10 h10" {D}/>'
                f'<path d="M{c+100} 6 q6 -12 12 0 q6 -12 12 0 l-12 14 z" {S}/>'
                + g(c-20, -96, f'<path d="M0 0 q20 -24 46 -6 q-8 10 -20 8 q-10 12 -26 -2 z" {S}/><circle cx="34" cy="-8" r="2" fill="#111"/><path d="M8 -6 l-10 -14 l14 4 M18 -12 l-2 -16 l10 10" {S}/><path d="M-2 2 q-14 6 -20 -6" {D}/>')),
      'records': (f'<path d="M{c-110} 24 v-40 h28 v40" {S}/><circle cx="{c-96}" cy="-4" r="8" {S}/><circle cx="{c-96}" cy="14" r="5" {S}/>'
                  f'<path d="M{c+80} 24 v-30" {T}/><rect x="{c+72}" y="-22" width="16" height="22" rx="8" {S}/>' + hatch(c+74, -20, 12, 18, 3, 0)
                  + f'<rect x="{c+96}" y="4" width="30" height="20" rx="3" {S}/><circle cx="{c+104}" cy="14" r="4" {D}/><circle cx="{c+118}" cy="14" r="4" {D}/>'
                  + ''.join(note(c - 60 + i*30, -130 - (i % 2) * 16, 0.8) for i in range(5))),
      'dev': (f'<rect x="{c-118}" y="-10" width="30" height="34" rx="2" {S}/>' + ''.join(f'<path d="M{c-114} {-4+i*7} h22" {D}/><circle cx="{c-94}" cy="{-4+i*7}" r="1.4" fill="#111"/>' for i in range(4))
              + f'<rect x="{c+92}" y="-6" width="28" height="20" rx="2" {S}/><path d="M{c+100} 14 v10 h12 v-10" {S}/><path d="M{c+97} 0 l4 4 l-4 4 M{c+106} 8 h8" {D}/>'
              + f'<path d="M{c-88} 10 q40 30 80 0 q30 -20 60 8" {D}/><path d="M{c+20} 22 q20 -30 70 -24" {D}/>'
              + g(c+70, -110, f'<circle r="12" {S}/><circle r="4" {D}/>' + ''.join(f'<rect x="-3" y="-17" width="6" height="7" transform="rotate({a})" {S}/>' for a in range(0, 360, 60)))),
      'studio': (f'<path d="M{c-120} 24 l12 -44 l12 44 M{c-108} -20 v-10" {S}/><rect x="{c-124}" y="-30" width="32" height="24" {S}/><path d="M{c-118} -14 q8 -10 18 -2" {D}/>'
                 f'<path d="M{c+76} 24 v-16 h20 v16" {S}/><path d="M{c+76} 8 q10 -8 20 0" {S}/><path d="M{c+86} 8 v-10 l10 -4" {D}/>'
                 + f'<path d="M{c-30} -150 q20 -14 -4 -30 q20 -10 4 -26" {D}/>'
                 + ''.join(f'<circle cx="{c+106+i*8}" cy="{20-i*2}" r="4" {S}/>' for i in range(3))),
    }
    b += g(0, 4, props[kind])
    return b

def crowd(points, accs):
    out = ''
    faces2 = ['happy', 'wonder', 'happy', 'sleepy', 'happy']
    for i, (x, y, s) in enumerate(points):
        out += sprite(x, y, s, ACC[accs[i % len(accs)]] if accs[i % len(accs)] else '', faces2[i % 5], i % 2 == 1)
    return out

files = {}
for kind in ['games', 'records', 'dev', 'studio']:
    body = ''.join(swirl(R.randint(20, 380), R.randint(20, 120), R.randint(8, 16)) for _ in range(5))
    body += ''.join(sparkle(R.randint(20, 380), R.randint(20, 140), R.randint(4, 8)) for _ in range(7))
    body += bird(330, 60) + bird(352, 80, 0.7) + cloud(10, 20, 0.7)
    body += g(40, 160, island_dense(kind))
    body += crowd([(110, 186, 0.5), (300, 186, 0.45), (78, 186, 0.38)], [kind, kind, None])
    files[f'island-{kind}.svg'] = svg(400, 370, body, f'Wyspa {kind} - line art')

# Hero: busy archipelago
hero = ''
for _ in range(16):
    hero += swirl(R.randint(20, 1580), R.randint(20, 220), R.randint(10, 26))
for _ in range(30):
    hero += sparkle(R.randint(20, 1580), R.randint(20, 300), R.randint(4, 9))
hero += cloud(40, 50, 1.2) + cloud(980, 30, 1.4) + cloud(560, 10, 0.9) + cloud(1320, 130, 1) + cloud(300, 150, 0.8)
hero += balloon(1480, 110, 0.9) + balloon(250, 120, 0.6) + kite(470, 110, 0.8) + kite(1230, 70, 0.6)
hero += ''.join(bird(R.randint(100, 1500), R.randint(40, 200), R.uniform(0.6, 1.2)) for _ in range(9))
# sea: many wave rows, fish, a whale, boats
for row in range(5):
    y0 = 600 + row * 16
    hero += f'<path d="M0 {y0} ' + ' '.join(f'q{25} {-10 if (i+row)%2 else 10} 50 0' for i in range(32)) + f'" {D if row else T}/>'
hero += fish(200, 650, 0.9) + fish(700, 670, 0.7) + fish(1250, 655, 1)
hero += g(1000, 640, f'<path d="M0 0 q40 -40 110 -10 q20 10 30 -10 q4 20 -14 30 q-60 20 -126 -10 z" {S}/><circle cx="24" cy="-14" r="2.5" fill="#111"/><path d="M40 -32 q-4 -18 6 -26 M40 -32 q8 -16 18 -18" {D}/>')
hero += g(420, 632, f'<path d="M-30 0 h60 l-10 14 h-40 z" {S}/><path d="M0 0 v-40 l24 30 z" {S}/>') + g(1400, 640, f'<path d="M-24 0 h48 l-8 12 h-32 z" {S}/><path d="M0 0 v-30 l-18 24 z" {S}/>')
pos = [('studio', 560, 200, 1.5), ('games', 110, 290, 1.05), ('records', 1090, 270, 1.1), ('dev', 860, 420, 0.8)]
for kind, x, y, s in pos:
    hero += g(x, y, island_dense(kind), s)
# mini floating rocks with crystals
for x, y, s in [(440, 470, 0.22), (1460, 420, 0.25), (70, 520, 0.2), (760, 110, 0.18), (1010, 520, 0.16)]:
    hero += g(x, y, island_base(320) + crystal(160, 30, 2), s)
hero += bridge(447, 318, 572, 236, 50) + bridge(1088, 300, 1040, 240, 30) + bridge(1010, 460, 1100, 330, 40)
# crowds on every island
hero += crowd([(700, 238, 0.9), (760, 238, 0.7), (920, 238, 0.8), (980, 238, 0.6), (640, 238, 0.6), (1020, 238, 0.55)], ['studio', None, 'records', 'games', None, 'dev'])
hero += crowd([(160, 318, 0.7), (230, 318, 0.55), (380, 318, 0.6)], ['games', 'games', None])
hero += crowd([(1150, 300, 0.7), (1220, 300, 0.55), (1380, 300, 0.6)], ['records', None, 'records'])
hero += crowd([(890, 442, 0.5), (1050, 442, 0.45)], ['dev', 'dev'])
hero += crowd([(510, 280, 0.45), (1065, 262, 0.4)], [None, 'games'])
hero += ''.join(note(1180 + i * 38, 160 - (i % 3) * 18, 0.7) for i in range(6))
files['hero-archipelago.svg'] = svg(1600, 690, hero, 'Scena hero - archipelag TSS')

for name, content in files.items():
    open(os.path.join(OUT, name), 'w').write(content)
print('dense pass', len(files), 'files')

# ---------------------------------------------------------------------------
# Maximal pass: patterns that fill space (scales, wave scallops, tentacle
# roots, stalactite teeth) and a sky beast curling across the hero.
def scales(x, y, w, h, r=7):
    out = ''
    for row in range(int(h // (r * 0.9))):
        off = (row % 2) * r
        for col in range(int(w // (r * 2)) + 1):
            cx = x + off + col * r * 2; cy = y + row * r * 0.9
            out += f'<path d="M{cx-r:.1f} {cy:.1f} a{r} {r} 0 0 0 {2*r} 0" {D}/>'
    return out

def seigaiha(x, y, w, rows, r=16):
    out = ''
    for row in range(rows):
        off = (row % 2) * r
        for col in range(int(w // (r * 2)) + 2):
            cx = x - r + off + col * r * 2; cy = y + row * r * 0.75
            for k in (1, 0.66, 0.33):
                out += f'<path d="M{cx-r*k:.1f} {cy:.1f} a{r*k:.1f} {r*k:.1f} 0 0 1 {2*r*k:.1f} 0" fill="{"#fff" if k == 1 else "none"}" stroke="#111" stroke-width="{1.6 if k == 1 else 1.1}"/>'
    return out

def tentacle(x, y, length, side=1, s=1):
    pts = []; cups = ''
    for i in range(24):
        t = i / 23
        px = x + side * math.sin(t * 3.2) * 18 * s + side * t * 10 * s
        py = y + t * length
        pts.append((px, py))
        if i % 3 == 1 and i < 21:
            cups += f'<circle cx="{px - side*4*s:.1f}" cy="{py:.1f}" r="{2.4*(1-t)*s+0.8:.1f}" {D}/>'
    left = ' L'.join(f'{px - 6*s*(1-i/23):.1f} {py:.1f}' for i, (px, py) in enumerate(pts))
    right = ' L'.join(f'{px + 6*s*(1-i/23):.1f} {py:.1f}' for i, (px, py) in reversed(list(enumerate(pts))))
    return f'<path d="M{left} L{right} Z" {S} stroke-width="2"/>' + cups

def teeth(x, y, w, n=7, h=12):
    step = w / n
    return f'<path d="M{x} {y} ' + ' '.join(f'l{step/2:.1f} {h if i % 2 == 0 else h*0.6} l{step/2:.1f} {-(h if i % 2 == 0 else h*0.6)}' for i in range(n)) + f'" {S} stroke-width="1.8"/>'

def eye(x, y, r=6):
    return f'<ellipse cx="{x}" cy="{y}" rx="{r*1.6}" ry="{r}" {S} stroke-width="1.8"/><circle cx="{x}" cy="{y}" r="{r*0.6}" fill="#111"/><circle cx="{x+r*0.2}" cy="{y-r*0.25}" r="{r*0.18}" fill="#fff"/>'

_clip = [0]
def underside_fill(w=320):
    """Pattern clipped to the rock's silhouette so nothing spills out."""
    h = w * 0.55
    c = w / 2
    _clip[0] += 1
    cid = f'rock{_clip[0]}'
    shape = (f'M0 20 Q{w*0.25} 0 {c} 6 Q{w*0.75} 0 {w} 20 Q{w*0.95} 60 {w*0.82} 80 Q{w*0.72} 120 {w*0.6} {h-20} '
             f'Q{c} {h+10} {w*0.42} {h-25} Q{w*0.28} 110 {w*0.18} 80 Q{w*0.04} 60 0 20 Z')
    inner = underside_pattern(w)
    tail = tentacle(w*0.47, h-24, 70, 1, 0.7) + tentacle(w*0.56, h-34, 50, -1, 0.55)
    return f'<clipPath id="{cid}"><path d="{shape}"/></clipPath><g clip-path="url(#{cid})">{inner}</g>' + tail

def underside_pattern(w=320):
    h = w * 0.55
    b = scales(w*0.2, 126, w*0.6, 60, 6)
    b += teeth(w*0.16, 80, w*0.68, 9, 10)
    b += eye(w*0.36, 112, 5) + eye(w*0.62, 132, 4)
    return b

def sky_beast(x, y, s=1):
    # long ribbon body curling across the sky, scaled, finned, with a head
    pts = [(i * 14, math.sin(i / 3.2) * 34 + math.sin(i / 1.7) * 6) for i in range(56)]
    top = ' L'.join(f'{px:.1f} {py - 18*(1 - i/70):.1f}' for i, (px, py) in enumerate(pts))
    bot = ' L'.join(f'{px:.1f} {py + 18*(1 - i/70):.1f}' for i, (px, py) in reversed(list(enumerate(pts))))
    b = f'<path d="M{top} L{bot} Z" {S}/>'
    for i in range(2, 54, 2):
        px, py = pts[i]
        b += f'<path d="M{px:.1f} {py - 12*(1-i/70):.1f} q6 {12*(1-i/70):.1f} 0 {24*(1-i/70):.1f}" {D}/>'
        if i % 6 == 0:
            b += f'<path d="M{px:.1f} {py - 18*(1-i/70):.1f} l6 -14 l6 12" {S} stroke-width="1.6"/>'
    hx, hy = pts[0]
    b += f'<path d="M{hx} {hy-20} q-50 -10 -64 10 q10 18 64 12 z" {S}/>' + eye(hx - 30, hy - 6, 5)
    b += teeth(hx - 60, hy + 6, 40, 5, 7) + f'<path d="M{hx-56} {hy-10} q-20 -20 -10 -36 M{hx-44} {hy-14} q-4 -26 14 -34" {D}/>'
    tx, ty = pts[-1]
    b += swirl(tx + 20, ty, 18, 2.6)
    return g(x, y, b, s)

files = {}
for kind in ['games', 'records', 'dev', 'studio']:
    body = ''.join(swirl(R.randint(20, 380), R.randint(20, 120), R.randint(8, 16)) for _ in range(7))
    body += ''.join(sparkle(R.randint(20, 380), R.randint(20, 140), R.randint(4, 8)) for _ in range(9))
    body += bird(330, 60) + bird(352, 80, 0.7) + cloud(10, 20, 0.7)
    body += g(40, 160, island_dense(kind) + underside_fill())
    body += crowd([(110, 186, 0.5), (300, 186, 0.45), (78, 186, 0.38), (190, 186, 0.32)], [kind, kind, None, kind])
    files[f'island-{kind}.svg'] = svg(400, 400, body, f'Wyspa {kind} - line art')

hero = seigaiha(0, 610, 1600, 8, 18)
for _ in range(22):
    hero += swirl(R.randint(20, 1580), R.randint(20, 260), R.randint(10, 26))
for _ in range(40):
    hero += sparkle(R.randint(20, 1580), R.randint(20, 320), R.randint(4, 9))
hero += sky_beast(330, 70, 1.0)
hero += cloud(40, 50, 1.2) + cloud(1320, 160, 1) + cloud(300, 190, 0.8)
hero += balloon(1490, 110, 0.9) + balloon(200, 150, 0.6) + kite(470, 150, 0.8) + kite(1260, 80, 0.6)
hero += ''.join(bird(R.randint(100, 1500), R.randint(40, 220), R.uniform(0.6, 1.2)) for _ in range(12))
hero += tentacle(260, 700, -110, 1, 1.4) + tentacle(1380, 700, -90, -1, 1.2) + tentacle(760, 705, -60, 1, 0.9)
hero += fish(200, 640, 0.9) + fish(640, 660, 0.7) + fish(1180, 645, 1)
hero += g(940, 632, f'<path d="M0 0 q40 -40 110 -10 q20 10 30 -10 q4 20 -14 30 q-60 20 -126 -10 z" {S}/><circle cx="24" cy="-14" r="2.5" fill="#111"/><path d="M40 -32 q-4 -18 6 -26 M40 -32 q8 -16 18 -18" {D}/>' + scales(20, -10, 80, 16, 5))
hero += g(450, 626, f'<path d="M-30 0 h60 l-10 14 h-40 z" {S}/><path d="M0 0 v-40 l24 30 z" {S}/>') + g(1480, 632, f'<path d="M-24 0 h48 l-8 12 h-32 z" {S}/><path d="M0 0 v-30 l-18 24 z" {S}/>')
for kind, x, y, s in pos:
    hero += g(x, y, island_dense(kind) + underside_fill(), s)
for x, y, s in [(440, 470, 0.22), (1460, 420, 0.25), (70, 520, 0.2), (760, 130, 0.18), (1010, 520, 0.16), (1540, 300, 0.15), (40, 330, 0.14)]:
    hero += g(x, y, island_base(320) + crystal(160, 30, 2) + scales(80, 60, 160, 30, 8), s)
hero += bridge(447, 318, 572, 236, 50) + bridge(1088, 300, 1040, 240, 30) + bridge(1010, 460, 1100, 330, 40)
hero += crowd([(700, 238, 0.9), (760, 238, 0.7), (920, 238, 0.8), (980, 238, 0.6), (640, 238, 0.6), (1020, 238, 0.55)], ['studio', None, 'records', 'games', None, 'dev'])
hero += crowd([(160, 318, 0.7), (230, 318, 0.55), (380, 318, 0.6), (300, 318, 0.45)], ['games', 'games', None, 'games'])
hero += crowd([(1150, 300, 0.7), (1220, 300, 0.55), (1380, 300, 0.6), (1330, 300, 0.45)], ['records', None, 'records', 'records'])
hero += crowd([(890, 442, 0.5), (1050, 442, 0.45), (970, 442, 0.4)], ['dev', 'dev', None])
hero += crowd([(510, 280, 0.45), (1065, 262, 0.4)], [None, 'games'])
hero += ''.join(note(1160 + i * 34, 190 - (i % 3) * 18, 0.7) for i in range(7))
files['hero-archipelago.svg'] = svg(1600, 700, hero, 'Scena hero - archipelag TSS')

for name, content in files.items():
    open(os.path.join(OUT, name), 'w').write(content)
print('maximal pass', len(files), 'files')
