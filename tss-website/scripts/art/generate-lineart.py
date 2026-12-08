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
for kind in ['games', 'records', 'dev', 'studio']:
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
