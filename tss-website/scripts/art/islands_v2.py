# Islands v2 (2026-12-08): big islands seen in 3/4 view. The top is a
# ground plane (ellipse) and every prop stands on it with a contact shadow,
# drawn back to front - nothing floats in the air. Black line art on white
# fills, for hand retouching and colouring.
import math, os, random, re

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', '..', 'public', 'art', 'lineart')

INK = '#111'
S = f'fill="#fff" stroke="{INK}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"'
T = f'fill="none" stroke="{INK}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"'
D = f'fill="none" stroke="{INK}" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"'


def dedupe_attrs(markup):
    """`{S} stroke-width="1.4"` repeats an attribute, which is fatal in a
    standalone SVG file (browsers refuse to load it as an image). Keep the
    last value of each repeated attribute."""
    def fix(m):
        tag = m.group(0)
        seen = {}
        for a in re.finditer(r'\s([\w:-]+)="[^"]*"', tag):
            seen[a.group(1)] = a
        keep = {a.span() for a in seen.values()}
        return re.sub(r'\s([\w:-]+)="[^"]*"', lambda a: a.group(0) if a.span() in keep else '', tag) if len(keep) < len(re.findall(r'\s[\w:-]+="', tag)) else tag
    return re.sub(r'<[a-zA-Z][^<>]*>', fix, markup)


def svg(w, h, body, title):
    body = dedupe_attrs(body)
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" width="{w}" height="{h}">\n'
            f'<title>{title}</title>\n{body}\n</svg>\n')


def g(x, y, body, s=1, flip=False):
    sx = -s if flip else s
    return f'<g transform="translate({x:.1f} {y:.1f}) scale({sx} {s})">{body}</g>'


def shadow(w, d=None):
    """Hatched contact shadow on the ground under an object of width w."""
    d = d or w * 0.22
    out = f'<ellipse cx="0" cy="0" rx="{w/2:.1f}" ry="{d/2:.1f}" fill="#fff" stroke="{INK}" stroke-width="1.2"/>'
    for i in range(-3, 4):
        x = i * w / 9
        out += f'<path d="M{x-d*0.25:.1f} {d*0.3:.1f} l{d*0.5:.1f} {-d*0.6:.1f}" {D}/>'
    return out


# --- props: origin = point on the ground, drawn upward --------------------

def tree_round(s=1):
    b = shadow(46, 12)
    b += '<path d="M-5 0 q2 -20 0 -40 h10 q-2 20 0 40 z" ' + S + '/><path d="M-1 -10 q2 -8 0 -16" ' + D + '/>'
    b += ('<path d="M-30 -46 q-12 -22 8 -34 q4 -24 30 -20 q22 -10 30 12 q20 6 10 28 q6 20 -18 22 '
          'q-14 14 -30 2 q-26 8 -30 -10 z" ' + S + '/>')
    b += '<path d="M-14 -52 q6 -6 12 -2 M8 -70 q6 -4 12 2 M12 -48 q6 4 10 -2 M-20 -72 q4 -6 10 -4" ' + D + '/>'
    return g(0, 0, b, s)


def tree_pine(s=1):
    b = shadow(36, 10) + '<path d="M-4 0 v-18 h8 v18" ' + S + '/>'
    for i, (w, y) in enumerate([(34, -16), (28, -38), (20, -58)]):
        b += f'<path d="M{-w} {y} L0 {y-34} L{w} {y} q{-w} 8 {-2*w} 0 z" {S}/>'
        b += f'<path d="M{-w*0.4:.1f} {y-6} l6 -6 M{w*0.3:.1f} {y-4} l-5 -6" {D}/>'
    return g(0, 0, b, s)


def bush(s=1):
    b = shadow(40, 10) + ('<path d="M-20 0 q-8 -14 4 -20 q2 -14 16 -10 q10 -10 18 2 q12 2 6 16 q4 10 -6 12 z" ' + S + '/>')
    b += '<circle cx="-6" cy="-12" r="1.8" fill="#111"/><circle cx="8" cy="-16" r="1.8" fill="#111"/><circle cx="2" cy="-6" r="1.8" fill="#111"/>'
    return g(0, 0, b, s)


def rock(s=1):
    b = shadow(40, 10) + '<path d="M-20 0 l-2 -12 l10 -12 l16 -2 l12 10 l2 16 z" ' + S + '/><path d="M-12 -24 l4 12 l14 4 M6 -26 l2 10" ' + D + '/>'
    return g(0, 0, b, s)


def flowers(s=1):
    b = ''
    for x, h in [(-10, 14), (0, 18), (10, 12)]:
        b += f'<path d="M{x} 0 v-{h}" {D}/><circle cx="{x}" cy="-{h}" r="3.2" {S} stroke-width="1.4"/><path d="M{x} -{h*0.5} q4 -4 6 0" {D}/>'
    return g(0, 0, b, s)


def fence(n=4, s=1):
    b = ''
    for i in range(n):
        x = i * 16
        b += f'<path d="M{x} 0 v-20 l3 -4 l3 4 v20 z" {S} stroke-width="1.8"/>'
    b += f'<path d="M-2 -8 h{(n-1)*16+8} M-2 -15 h{(n-1)*16+8}" {T}/>'
    return g(0, 0, b, s)


def lamp(s=1):
    b = shadow(18, 6) + '<path d="M0 0 v-52" ' + T + '/><path d="M-6 0 h12" ' + T + '/>'
    b += '<path d="M-7 -52 h14 l-3 -10 h-8 z" ' + S + '/><path d="M-4 -62 h8 l-4 -5 z" ' + S + '/>'
    return g(0, 0, b, s)


def bench(s=1):
    b = shadow(44, 8) + '<rect x="-22" y="-16" width="44" height="5" rx="2" ' + S + '/><rect x="-22" y="-28" width="44" height="6" rx="2" ' + S + '/>'
    b += '<path d="M-18 -11 v11 M18 -11 v11 M-18 -22 v6 M18 -22 v6" ' + T + '/>'
    return g(0, 0, b, s)


def signpost(text_lines=2, s=1):
    b = shadow(20, 6) + '<path d="M0 0 v-48" ' + S + '/>'
    b += '<path d="M-2 -44 h28 l6 6 l-6 6 h-28 z" ' + S + '/><path d="M2 -26 h-26 l-6 6 l6 6 h26 z" ' + S + '/>'
    b += '<path d="M4 -38 h16 M-20 -20 h16" ' + D + '/>'
    return g(0, 0, b, s)


def barrel(s=1):
    b = shadow(24, 7) + '<path d="M-10 0 q-4 -14 0 -28 h20 q4 14 0 28 z" ' + S + '/><path d="M-12 -8 h24 M-12 -20 h24" ' + D + '/><ellipse cx="0" cy="-28" rx="10" ry="3" ' + S + ' stroke-width="1.6"/>'
    return g(0, 0, b, s)


def crates(s=1):
    b = shadow(46, 9)
    for x, y in [(-22, -20), (0, -20), (-11, -40)]:
        b += f'<rect x="{x}" y="{y}" width="22" height="20" {S}/><path d="M{x} {y} l22 20 M{x+3} {y+3} h16" {D}/>'
    return g(0, 0, b, s)


def well(s=1):
    b = shadow(50, 12) + '<path d="M-20 0 v-18 h40 v18" ' + S + '/><ellipse cx="0" cy="-18" rx="20" ry="5" ' + S + '/>'
    b += '<path d="M-20 -10 h40 M-10 0 v-8 M8 0 v-8" ' + D + '/><path d="M-16 -20 v-30 M16 -20 v-30" ' + T + '/>'
    b += '<path d="M-24 -48 l24 -14 l24 14 z" ' + S + '/><path d="M0 -48 v14" ' + D + '/><rect x="-4" y="-34" width="8" height="8" ' + S + ' stroke-width="1.4"/>'
    return g(0, 0, b, s)


def path_stones(points):
    out = ''
    for x, y in points:
        out += f'<ellipse cx="{x}" cy="{y}" rx="9" ry="3.6" {S} stroke-width="1.4"/>'
    return out


def sprite(acc='', face='happy', s=1, flip=False):
    b = shadow(46, 9)
    b += f'<ellipse cx="-11" cy="-3" rx="9" ry="4.5" {S}/><ellipse cx="11" cy="-3" rx="9" ry="4.5" {S}/>'
    b += f'<path d="M-26 -14 Q-30 -52 0 -68 Q30 -52 26 -14 Q22 -4 0 -4 Q-22 -4 -26 -14 Z" {S}/>'
    b += f'<path d="M-5 -68 q4 -9 11 -7" {T}/>'
    b += f'<path d="M-25 -28 q-10 2 -12 9 M25 -28 q10 2 12 9" {S}/>'
    if face == 'happy':
        b += '<circle cx="-8" cy="-39" r="3.2" fill="#111"/><circle cx="8" cy="-39" r="3.2" fill="#111"/>' + f'<path d="M-5 -30 q5 5 10 0" {T}/>'
    elif face == 'wonder':
        b += '<circle cx="-8" cy="-39" r="4" fill="#111"/><circle cx="8" cy="-39" r="4" fill="#111"/>' + f'<ellipse cx="0" cy="-28" rx="2.6" ry="3.4" {T}/>'
    else:
        b += f'<path d="M-12 -39 q4 3 8 0 M4 -39 q4 3 8 0" {T}/><path d="M-4 -29 q4 2 8 0" {T}/>'
    b += f'<path d="M-17 -33 q-3 2 -2 5 M17 -33 q3 2 2 5" {D}/>'
    b += acc
    return g(0, 0, b, s, flip)


ACC = {
    'games': f'<rect x="-20" y="-21" width="40" height="16" rx="8" {S}/><path d="M-13 -13 h7 M-9.5 -16.5 v7" {T}/><circle cx="8" cy="-14" r="2" fill="#111"/><circle cx="13" cy="-10" r="2" fill="#111"/>',
    'records': f'<path d="M-27 -40 Q-27 -76 0 -76 Q27 -76 27 -40" fill="none" stroke="#111" stroke-width="3.6"/><rect x="-33" y="-46" width="9" height="16" rx="4" {S}/><rect x="24" y="-46" width="9" height="16" rx="4" {S}/>',
    'dev': f'<rect x="-18" y="-22" width="36" height="20" rx="3" {S}/><path d="M-24 -2 h48" {S}/><path d="M-7 -16 l-5 4 l5 4 M7 -16 l5 4 l-5 4" {D}/>',
    'films': f'<path d="M14 -30 l26 -8 l2 6 l-26 8 z" {S}/><rect x="14" y="-24" width="28" height="18" {S}/><path d="M20 -33 l3 -6 M29 -35 l3 -6" {T}/>',
    'studio': f'<path d="M24 -18 l18 -26" fill="none" stroke="#111" stroke-width="3.6" stroke-linecap="round"/><path d="M40 -42 q5 -9 9 -5 q2 5 -7 9 z" {S}/>',
    None: '',
}


# --- themed landmarks and props --------------------------------------------

def house(s=1, door=True, chimney=True):
    b = shadow(120, 22)
    b += '<path d="M-50 0 v-60 h100 v60 z" ' + S + '/>'
    b += '<path d="M50 0 l30 -14 v-56 l-30 10" ' + S + '/>'  # side wall for depth
    b += '<path d="M-60 -58 l60 -46 l60 46 z" ' + S + '/><path d="M60 -58 l30 -14 l-30 -32 l-60 0" ' + S + '/>'
    for i in range(5):
        b += f'<path d="M{-46+i*8} {-60-i*6} l{60-i*8} 0" {D}/>' if False else ''
    b += ''.join(f'<path d="M{-52+i*10} -60 l{2} -6" {D}/>' for i in range(11))
    if chimney:
        b += '<path d="M24 -84 v-22 h14 v32" ' + S + '/>'
        b += '<path d="M31 -108 q-6 -10 2 -18 q8 -8 0 -18" ' + D + '/>'
    if door:
        b += '<path d="M-12 0 v-34 q12 -12 24 0 v34" ' + S + '/><circle cx="6" cy="-16" r="1.8" fill="#111"/>'
    b += '<rect x="-42" y="-46" width="20" height="18" ' + S + '/><path d="M-32 -46 v18 M-42 -37 h20" ' + D + '/>'
    b += '<rect x="22" y="-46" width="20" height="18" ' + S + '/><path d="M32 -46 v18 M22 -37 h20" ' + D + '/>'
    b += '<path d="M-44 -26 h24 M20 -26 h24" ' + T + '/>' + ''.join(f'<circle cx="{-40+i*6}" cy="-29" r="2.4" {S} stroke-width="1.2"/>' for i in range(4))
    b += ''.join(f'<path d="M{-50} {-10-i*12} h6 M{40} {-4-i*12} h8" {D}/>' for i in range(4))
    return g(0, 0, b, s)


def castle(s=1):
    b = shadow(200, 30)
    b += '<path d="M-70 0 v-80 h140 v80 z" ' + S + '/>'
    b += ''.join(f'<rect x="{-70+i*20}" y="-92" width="12" height="12" {S}/>' for i in range(7))
    b += '<path d="M-20 0 v-40 q20 -22 40 0 v40" ' + S + '/>' + ''.join(f'<path d="M{-16+i*8} -40 v40" {D}/>' for i in range(5))
    for tx in (-96, 96):
        b += f'<path d="M{tx-22} 0 v-120 h44 v120 z" {S}/>'
        b += f'<path d="M{tx-28} -120 l28 -44 l28 44 z" {S}/>'
        b += f'<path d="M{tx} -164 v-24 l20 7 l-20 7" {S}/>'
        b += f'<path d="M{tx-6} -90 v-16 q6 -8 12 0 v16 z" {S}/><path d="M{tx-6} -50 v-14 q6 -8 12 0 v14 z" {S}/>'
    for y in range(-70, 0, 14):
        for x in range(-64, 64, 24):
            b += f'<path d="M{x+(y//14)%2*12} {y} h14" {D}/>'
    b += '<path d="M-40 -66 v24 l-6 -4 M40 -66 v24 l6 -4" ' + T + '/>'
    return g(0, 0, b, s)


def arcade(s=1):
    b = shadow(46, 10)
    b += '<path d="M-20 0 v-52 l6 -24 h30 l4 10 v66 z" ' + S + '/><path d="M20 0 l8 -4 v-62 l-8 -10" ' + S + '/>'
    b += '<rect x="-14" y="-66" width="26" height="22" rx="2" ' + S + '/><path d="M-8 -52 l5 -6 l5 6 l5 -6" ' + D + '/>'
    b += '<path d="M-20 -40 h40 l-4 8 h-36 z" ' + S + '/><circle cx="-6" cy="-36" r="2.4" fill="#111"/><circle cx="6" cy="-36" r="2.4" fill="#111"/><path d="M-12 -36 v-6" ' + T + '/>'
    b += '<rect x="-8" y="-22" width="16" height="8" ' + S + ' stroke-width="1.4"/>'
    return g(0, 0, b, s)


def chest(s=1):
    b = shadow(40, 9) + '<rect x="-18" y="-20" width="36" height="20" ' + S + '/><path d="M-18 -20 q18 -18 36 0" ' + S + '/>'
    b += '<path d="M-10 -20 v20 M10 -20 v20" ' + D + '/><rect x="-4" y="-16" width="8" height="8" ' + S + ' stroke-width="1.4"/>'
    b += '<circle cx="-10" cy="-30" r="3" ' + S + ' stroke-width="1.2"/><circle cx="12" cy="-28" r="3" ' + S + ' stroke-width="1.2"/>'
    return g(0, 0, b, s)


def dice(s=1):
    b = shadow(30, 8) + '<path d="M-14 0 v-24 h24 v24 z" ' + S + '/><path d="M10 0 l8 -6 v-24 l-8 6 M-14 -24 l8 -6 h24" ' + S + '/>'
    b += '<circle cx="-7" cy="-17" r="2" fill="#111"/><circle cx="3" cy="-7" r="2" fill="#111"/><circle cx="-2" cy="-12" r="2" fill="#111"/>'
    return g(0, 0, b, s)


def dummy(s=1):
    b = shadow(26, 7) + '<path d="M0 0 v-44" ' + S + '/><path d="M-16 -36 h32" ' + S + '/><ellipse cx="0" cy="-40" rx="10" ry="12" ' + S + '/>'
    b += '<circle cx="0" cy="-58" r="8" ' + S + '/><circle cx="0" cy="-40" r="5" ' + D + '/><circle cx="0" cy="-40" r="1.6" fill="#111"/>'
    return g(0, 0, b, s)


def stage(s=1):
    b = shadow(220, 34)
    b += '<path d="M-100 0 v-24 h200 v24 z" ' + S + '/><path d="M-100 -24 l14 -10 h172 l14 10" ' + S + '/>'
    b += ''.join(f'<path d="M{-96+i*16} -8 h10" {D}/>' for i in range(13))
    b += '<path d="M-90 -34 v-96 M90 -34 v-96" ' + S + '/><path d="M-96 -130 h192" ' + S + '/>'
    b += '<path d="M-90 -128 q20 40 6 90 M90 -128 q-20 40 -6 90" ' + S + '/>'
    b += ''.join(f'<path d="M{-80+i*32} -130 l6 10 l6 -10" {T}/>' for i in range(6))
    for x in (-70, 52):
        b += f'<rect x="{x}" y="-78" width="22" height="44" rx="2" {S}/><circle cx="{x+11}" cy="-64" r="7" {S}/><circle cx="{x+11}" cy="-44" r="5" {S}/>'
    b += '<path d="M0 -34 v-40" ' + T + '/><rect x="-5" y="-86" width="10" height="14" rx="5" ' + S + '/><path d="M-10 -34 h20" ' + T + '/>'
    return g(0, 0, b, s)


def gramophone(s=1):
    b = shadow(60, 12) + '<rect x="-24" y="-20" width="48" height="20" ' + S + '/><path d="M-24 -20 l6 -4 h48 l-6 4" ' + S + '/>'
    b += '<path d="M10 -24 v-20 q4 -8 12 -10" ' + T + '/><path d="M20 -56 q10 -36 50 -42 q-8 30 -30 54 q-8 2 -20 -12 z" ' + S + '/><path d="M28 -54 q14 -22 36 -36" ' + D + '/>'
    b += '<ellipse cx="-4" cy="-22" rx="14" ry="3" ' + S + ' stroke-width="1.4"/>'
    return g(0, 0, b, s)


def piano(s=1):
    b = shadow(70, 12) + '<path d="M-34 0 v-40 h68 v40" ' + S + '/><path d="M-34 -40 l8 -8 h68 l-8 8" ' + S + '/>'
    b += '<rect x="-30" y="-30" width="60" height="10" ' + S + ' stroke-width="1.4"/>' + ''.join(f'<path d="M{-26+i*6} -30 v6" {D}/>' for i in range(9))
    b += '<path d="M-30 0 v-6 M30 0 v-6" ' + T + '/>'
    return g(0, 0, b, s)


def speakers(s=1):
    b = shadow(40, 9)
    for y in (0, -30):
        b += f'<rect x="-18" y="{y-30}" width="36" height="30" rx="2" {S}/><circle cx="0" cy="{y-15}" r="9" {S}/><circle cx="0" cy="{y-15}" r="3" {D}/>'
    return g(0, 0, b, s)


def vinyl_crate(s=1):
    b = shadow(36, 8) + '<rect x="-16" y="-20" width="32" height="20" ' + S + '/>'
    b += ''.join(f'<path d="M{-12+i*6} -20 l2 -12" {T}/>' for i in range(5))
    return g(0, 0, b, s)


def workshop(s=1):
    b = shadow(170, 28)
    b += '<path d="M-70 0 v-70 h120 v70 z" ' + S + '/><path d="M50 0 l30 -14 v-66 l-30 10" ' + S + '/>'
    b += '<path d="M-78 -68 h136 l30 -14 h-136 z" ' + S + '/>'
    b += '<rect x="-56" y="-52" width="40" height="52" ' + S + '/>' + ''.join(f'<path d="M-56 {-44+i*8} h40" {D}/>' for i in range(6))
    b += '<rect x="0" y="-52" width="34" height="24" ' + S + '/><path d="M17 -52 v24 M0 -40 h34" ' + D + '/>'
    b += '<path d="M64 -86 v-26 h14 v20" ' + S + '/><path d="M70 -114 q-8 -12 2 -22 q10 -10 0 -22" ' + D + '/>'
    # gear mounted on the front wall, not floating
    gx, gy = -10, -96
    b += ''.join(f'<rect x="{gx-4}" y="{gy-26}" width="8" height="9" rx="1.5" transform="rotate({a} {gx} {gy})" {S} stroke-width="1.8"/>' for a in range(0, 360, 45))
    b += f'<circle cx="{gx}" cy="{gy}" r="19" {S}/><circle cx="{gx}" cy="{gy}" r="6" {S}/><path d="M{gx} {gy+19} v10" {T}/>'
    # dish on the roof, standing on it
    b += '<path d="M-60 -76 v-16" ' + T + '/><path d="M-80 -100 q20 26 40 0 z" ' + S + '/><path d="M-60 -96 l8 -14" ' + T + '/><circle cx="-51" cy="-111" r="3" ' + S + '/>'
    return g(0, 0, b, s)


def server_rack(s=1):
    b = shadow(36, 8) + '<path d="M-16 0 v-62 h32 v62 z" ' + S + '/><path d="M16 0 l6 -4 v-62 l-6 4 M-16 -62 l6 -4 h32" ' + S + '/>'
    b += ''.join(f'<path d="M-12 {-56+i*10} h18" {D}/><circle cx="10" cy="{-56+i*10}" r="1.6" fill="#111"/>' for i in range(6))
    return g(0, 0, b, s)


def workbench(s=1):
    b = shadow(70, 10) + '<path d="M-32 -26 h64 v6 h-64 z" ' + S + '/><path d="M-28 -20 v20 M28 -20 v20 M-28 -8 h56" ' + T + '/>'
    b += '<path d="M-20 -26 l6 -12 l6 12 M6 -26 v-10 h12 v10" ' + S + ' stroke-width="1.8"/><path d="M-4 -30 l14 -10" ' + T + '/>'
    return g(0, 0, b, s)


def robot(s=1):
    b = shadow(34, 8) + '<rect x="-14" y="-40" width="28" height="30" rx="4" ' + S + '/><rect x="-10" y="-58" width="20" height="16" rx="3" ' + S + '/>'
    b += '<circle cx="-4" cy="-50" r="2" fill="#111"/><circle cx="4" cy="-50" r="2" fill="#111"/><path d="M0 -58 v-6" ' + T + '/><circle cx="0" cy="-66" r="2" ' + S + '/>'
    b += '<path d="M-10 -10 v10 M10 -10 v10 M-14 -32 l-8 10 M14 -32 l8 10" ' + T + '/>'
    return g(0, 0, b, s)


def easel(s=1):
    b = shadow(40, 9) + '<path d="M-14 0 l12 -60 M14 0 l-12 -60 M0 0 v-30" ' + T + '/>'
    b += '<rect x="-20" y="-58" width="40" height="30" ' + S + '/><path d="M-14 -38 q8 -14 16 -4 q6 -8 12 2" ' + D + '/><circle cx="10" cy="-50" r="3" ' + D + '/>'
    return g(0, 0, b, s)


def paint_cans(s=1):
    b = shadow(40, 8)
    for x, h in [(-12, 14), (4, 18), (16, 12)]:
        b += f'<path d="M{x-7} 0 v-{h} h14 v{h} z" {S} stroke-width="1.8"/><ellipse cx="{x}" cy="-{h}" rx="7" ry="2" {S} stroke-width="1.4"/>'
    b += '<path d="M4 -18 q-2 6 2 10" ' + D + '/>'
    return g(0, 0, b, s)


def windmill(s=1):
    b = shadow(60, 12) + '<path d="M-20 0 l8 -80 h24 l8 80 z" ' + S + '/><path d="M-14 -80 l14 -14 l14 14" ' + S + '/>'
    b += '<path d="M-6 0 v-20 q6 -8 12 0 v20" ' + S + '/><rect x="-4" y="-52" width="8" height="10" ' + S + ' stroke-width="1.4"/>'
    for a in (20, 110, 200, 290):
        b += f'<path d="M0 -84 l6 -4 l0 -44 l-12 0 l0 44 z" transform="rotate({a} 0 -84)" {S} stroke-width="1.8"/>'
    b += '<circle cx="0" cy="-84" r="4" ' + S + '/>'
    return g(0, 0, b, s)


def mailbox(s=1):
    b = shadow(20, 6) + '<path d="M0 0 v-30" ' + T + '/><path d="M-10 -30 v-12 q10 -10 20 0 v12 z" ' + S + '/><path d="M10 -40 v-10 h6 v4 h-6" ' + T + '/>'
    return g(0, 0, b, s)


def garden(s=1):
    b = '<path d="M-40 0 h80 l-6 -14 h-68 z" ' + S + '/>'
    b += ''.join(f'<path d="M{-30+i*12} -14 q-4 -10 0 -16 q4 6 0 16" {S} stroke-width="1.4"/>' for i in range(6))
    return g(0, 0, b, s)


def market_stall(s=1):
    b = shadow(90, 16) + '<path d="M-38 0 v-50 M38 0 v-50" ' + T + '/><path d="M-40 -20 h80 v20 h-80 z" ' + S + '/>'
    b += '<path d="M-46 -50 h92 l-8 -18 h-76 z" ' + S + '/>' + ''.join(f'<path d="M{-46+i*15.3:.1f} -50 q7.6 10 15.3 0" {S} stroke-width="1.6"/>' for i in range(6))
    b += ''.join(f'<circle cx="{-28+i*11}" cy="-24" r="4" {S} stroke-width="1.4"/>' for i in range(6))
    return g(0, 0, b, s)


def tent(s=1):
    b = shadow(80, 14) + '<path d="M-38 0 l38 -62 l38 62 z" ' + S + '/><path d="M0 -62 v-14 l14 5 l-14 5" ' + T + '/>'
    b += '<path d="M-8 0 l8 -26 l8 26" ' + S + '/><path d="M-38 0 l-10 4 M38 0 l10 4" ' + D + '/>'
    return g(0, 0, b, s)


def tower(s=1):
    b = shadow(56, 12) + '<path d="M-18 0 l6 -110 h24 l6 110 z" ' + S + '/>'
    b += '<path d="M-26 -110 h52 l-6 -12 h-40 z" ' + S + '/><path d="M-22 -122 v-26 M22 -122 v-26 M-28 -148 l28 -26 l28 26 z" ' + S + '/>'
    b += ''.join(f'<path d="M{-14+i*1.2:.1f} {-20-i*22} h{28-i*2.4:.1f}" {D}/>' for i in range(5))
    b += '<path d="M-6 0 v-18 q6 -8 12 0 v18" ' + S + '/>'
    return g(0, 0, b, s)


def cottage(s=1, variant=0):
    b = shadow(84, 16) + '<path d="M-34 0 v-42 h68 v42 z" ' + S + '/><path d="M34 0 l18 -9 v-40 l-18 7" ' + S + '/>'
    if variant % 2:
        b += '<path d="M-42 -40 l42 -34 l42 34 z" ' + S + '/><path d="M42 -40 l18 -9 l-18 -28 l-42 0" ' + S + '/>'
    else:
        b += '<path d="M-40 -40 h80 l18 -9 v-12 h-80 l-18 9 z" ' + S + '/><path d="M-40 -40 v-12 h80 v12" ' + S + '/>'
    b += '<path d="M-8 0 v-24 h16 v24" ' + S + '/><rect x="-28" y="-34" width="14" height="12" ' + S + ' stroke-width="1.6"/><rect x="16" y="-34" width="14" height="12" ' + S + ' stroke-width="1.6"/>'
    return g(0, 0, b, s)


def cinema(s=1):
    b = shadow(210, 32)
    b += '<path d="M-90 0 v-96 h180 v96 z" ' + S + '/><path d="M90 0 l28 -13 v-92 l-28 9" ' + S + '/>'
    b += '<path d="M-100 -96 h200 l-10 -40 h-180 z" ' + S + '/><path d="M100 -96 l28 -13 l-10 -36 l-28 9" ' + S + '/>'
    b += ''.join(f'<circle cx="{-84+i*14}" cy="-142" r="4" {S} stroke-width="1.4"/>' for i in range(13))
    b += '<rect x="-60" y="-126" width="120" height="22" rx="3" ' + S + '/>'
    b += '<text x="0" y="-108" text-anchor="middle" font-family="Arial Black, Arial, sans-serif" font-weight="900" font-size="17" letter-spacing="3" fill="#111">FILMS</text>'
    b += '<path d="M-26 0 v-46 h52 v46" ' + S + '/><path d="M0 -46 v46" ' + D + '/><circle cx="-5" cy="-22" r="2" fill="#111"/><circle cx="5" cy="-22" r="2" fill="#111"/>'
    for x in (-78, 42):
        b += f'<rect x="{x}" y="-82" width="36" height="50" rx="2" {S}/><path d="M{x+6} -74 h24 M{x+6} -40 h24" {D}/><path d="M{x+10} -64 q8 -10 16 0 q-8 10 -16 0 z" {D}/>'
    b += '<path d="M-90 -6 h180" ' + D + '/>'
    return g(0, 0, b, s)


def movie_camera(s=1):
    b = shadow(60, 12) + '<path d="M0 -40 L-22 0 M0 -40 L22 0 M0 -40 L4 4" ' + T + '/>'
    b += '<rect x="-24" y="-66" width="40" height="26" rx="3" ' + S + '/><path d="M16 -60 l14 -6 v26 l-14 -6 z" ' + S + '/>'
    b += '<circle cx="-14" cy="-78" r="11" ' + S + '/><circle cx="8" cy="-78" r="11" ' + S + '/><circle cx="-14" cy="-78" r="3" ' + D + '/><circle cx="8" cy="-78" r="3" ' + D + '/>'
    return g(0, 0, b, s)


def clapper(s=1):
    b = shadow(40, 8) + '<rect x="-18" y="-24" width="36" height="24" ' + S + '/><path d="M-12 -18 h24 M-12 -11 h18 M-12 -5 h12" ' + D + '/>'
    b += '<path d="M-18 -24 l34 -10 l2 7 l-34 10 z" ' + S + '/><path d="M-10 -27 l4 -7 M0 -30 l4 -7 M10 -33 l4 -6" ' + T + '/>'
    return g(0, 0, b, s)


def directors_chair(s=1):
    b = shadow(40, 9) + '<path d="M-14 0 L14 -26 M14 0 L-14 -26" ' + T + '/><path d="M-16 -26 h32 v-4 h-32 z" ' + S + '/>'
    b += '<path d="M-14 -30 v-26 M14 -30 v-26" ' + T + '/><rect x="-16" y="-54" width="32" height="12" ' + S + '/>'
    return g(0, 0, b, s)


def spotlight(s=1):
    b = shadow(40, 9) + '<path d="M0 0 v-40 M-14 0 l14 -18 l14 18" ' + T + '/>'
    b += '<path d="M-8 -40 h16 l6 -22 h-28 z" ' + S + '/><ellipse cx="0" cy="-62" rx="14" ry="5" ' + S + '/>'
    b += '<path d="M-10 -72 l-10 -16 M0 -74 v-18 M10 -72 l10 -16" ' + D + '/>'
    return g(0, 0, b, s)


def film_reels(s=1):
    b = shadow(52, 10)
    for x, y, r in [(-12, -14, 14), (12, -12, 12), (0, -36, 12)]:
        b += f'<circle cx="{x}" cy="{y}" r="{r}" {S}/><circle cx="{x}" cy="{y}" r="3" {D}/>'
        b += ''.join(f'<circle cx="{x+r*0.55*math.cos(a):.1f}" cy="{y+r*0.55*math.sin(a):.1f}" r="2.4" {D}/>' for a in (0, 2.1, 4.2))
    b += '<path d="M24 -10 q14 4 12 -10 q-2 -10 12 -12" ' + T + '/>'
    return g(0, 0, b, s)


def popcorn_cart(s=1):
    b = shadow(70, 12) + '<rect x="-28" y="-46" width="50" height="36" ' + S + '/><path d="M-28 -10 h50" ' + T + '/>'
    b += '<circle cx="-18" cy="-4" r="6" ' + S + '/><circle cx="14" cy="-4" r="6" ' + S + '/><path d="M22 -30 h12 v-8" ' + T + '/>'
    b += '<path d="M-32 -46 h58 l-6 -14 h-46 z" ' + S + '/>'
    b += ''.join(f'<circle cx="{-20+i*7}" cy="{-22-(i%2)*6}" r="3.4" {S} stroke-width="1.2"/>' for i in range(7))
    return g(0, 0, b, s)


def mushrooms(s=1):
    b = shadow(40, 7)
    for x, h, r in [(-10, 16, 9), (6, 22, 11), (16, 10, 6)]:
        b += f'<path d="M{x-3} 0 v-{h} h6 v{h} z" {S} stroke-width="1.6"/>'
        b += f'<path d="M{x-r} -{h} q{r} -{r*1.4:.1f} {2*r} 0 z" {S} stroke-width="1.8"/>'
        b += f'<circle cx="{x-r*0.3:.1f}" cy="-{h+r*0.45:.1f}" r="1.6" fill="#111"/>'
    return g(0, 0, b, s)


def pond(s=1):
    b = '<ellipse cx="0" cy="0" rx="48" ry="14" ' + S + '/><path d="M-30 -2 q8 -4 16 0 M6 4 q8 -4 16 0 M-8 -6 q6 -3 12 0" ' + D + '/>'
    b += ''.join(f'<path d="M{x} -4 q-2 -12 1 -18 M{x+3} -4 q2 -10 -1 -14" {D}/>' for x in (-46, 40))
    return g(0, 0, b, s)


# --- the island ------------------------------------------------------------

def street_v(u):
    """The island's main street: enters at the left rim, dips toward the
    viewer and leaves at the right rim. Sprites walk along it, so nothing
    taller than grass stands on it or in front of it."""
    return 0.12 + 0.6 * (1 - u * u)


def island(kind, W=1000, seed=1):
    """Returns (markup, meta). Coordinates: the ground ellipse is centred at
    (cx, cy) inside a box that starts at y=0 with TOP room for tall props."""
    R = random.Random(seed)
    TOP, PADX = 400, 90
    rx, ry = W / 2, W * 0.18
    cx, cy = PADX + W / 2, TOP + ry
    rim = 30
    depth = W * 0.48
    b = ''
    # rocky underside: wide at the rim, tapering to a jagged point
    pts = []
    n = 16
    for i in range(n + 1):
        t = i / n
        x = cx - rx + t * 2 * rx
        taper = math.sin(t * math.pi) ** 0.7
        y = cy + rim + ry * 0.9 * math.sin(t * math.pi) ** 0.5 + depth * taper * (0.7 + 0.3 * R.random()) * (1 - 0.3 * abs(t - 0.5))
        pts.append((x, y))
    under = f'M{cx-rx:.1f} {cy:.1f} L{cx-rx:.1f} {cy+rim:.1f} ' + ' '.join(
        f'L{x:.1f} {y:.1f}' for x, y in pts[1:-1]) + f' L{cx+rx:.1f} {cy+rim:.1f} L{cx+rx:.1f} {cy:.1f} Z'
    b += f'<path d="{under}" {S}/>'
    bottom = max(y for _, y in pts)
    def rock_top(t):
        """Lowest point of the front rim at t (where the rock face starts)."""
        return cy + rim + ry * math.sin(t * math.pi) ** 0.5 * 0.9

    def rock_bottom(t):
        k = min(int(t * n), n - 1); f = t * n - k
        return pts[k][1] + (pts[k + 1][1] - pts[k][1]) * f

    # strata: broken, slightly wavy bands, as on layered rock
    for k in range(1, 4):
        seg = []
        for i in range(41):
            t = 0.06 + 0.88 * i / 40
            top, bot = rock_top(t), rock_bottom(t)
            y = top + (bot - top) * k * 0.24 + R.uniform(-2.5, 2.5)
            if y < bot - 12:
                seg.append((cx - rx + t * 2 * rx, y))
            if (len(seg) > 1 and R.random() < 0.12) or (seg and y >= bot - 12):
                b += '<path d="M' + ' L'.join(f'{x:.1f} {y:.1f}' for x, y in seg) + f'" {T}/>'
                seg = []
        if len(seg) > 1:
            b += '<path d="M' + ' L'.join(f'{x:.1f} {y:.1f}' for x, y in seg) + f'" {T}/>'
    # facets: creases running up from every notch of the jagged base
    for i in range(2, n - 1):
        x, y = pts[i]
        t = i / n
        reach = (y - rock_top(t)) * R.uniform(0.35, 0.6)
        mx = x + R.uniform(-14, 14)
        b += f'<path d="M{x:.1f} {y:.1f} L{mx:.1f} {y-reach*0.55:.1f} L{mx+R.uniform(-10,10):.1f} {y-reach:.1f}" {T}/>'
    # shaded side (light from the upper left): hatching on the right flank
    for _ in range(9):
        t = R.uniform(0.7, 0.9)
        top, bot = rock_top(t), rock_bottom(t)
        y0 = R.uniform(top + 30, bot - 40)
        x0 = cx - rx + t * 2 * rx
        for h in range(R.randint(3, 6)):
            b += f'<path d="M{x0+h*8:.1f} {y0+h*2:.1f} l-9 14" {D}/>'
    # a few big boulders set into the rock, each with a crack
    for _ in range(7):
        t = R.uniform(0.2, 0.8)
        top, bot = rock_top(t), rock_bottom(t)
        x = cx - rx + t * 2 * rx; y = R.uniform(top + 40, top + (bot - top) * 0.55)
        w = R.uniform(14, 24)
        b += (f'<path d="M{x-w:.1f} {y:.1f} l{w*0.3:.1f} {-w*0.6:.1f} l{w*0.9:.1f} {-w*0.2:.1f} l{w*0.8:.1f} {w*0.5:.1f} '
              f'l{-w*0.2:.1f} {w*0.6:.1f} l{-w*1.1:.1f} {w*0.2:.1f} z" {S} stroke-width="2"/>')
        b += f'<path d="M{x-w*0.2:.1f} {y-w*0.5:.1f} l{w*0.2:.1f} {w*0.4:.1f} l{-w*0.1:.1f} {w*0.3:.1f}" {D}/>'
    # small rock pieces at the tips of the base, still attached
    for i in range(2, n - 1):
        x, y = pts[i]
        if pts[i][1] > pts[i - 1][1] and pts[i][1] > pts[i + 1][1] and R.random() < 0.8:
            L = R.uniform(14, 26)
            b += f'<path d="M{x-7:.1f} {y-3:.1f} L{x+R.uniform(-3,3):.1f} {y+L:.1f} L{x+7:.1f} {y-3:.1f}" {S} stroke-width="2"/>'
    # roots and vines hang from the soil band just under the rim
    for _ in range(11):
        t = R.uniform(0.1, 0.9); x = cx - rx + t * 2 * rx
        y = rock_top(t) - 2
        L = R.uniform(30, 80)
        sway = R.uniform(-10, 10)
        b += f'<path d="M{x:.1f} {y:.1f} q{sway:.1f} {L*0.5:.1f} {sway*0.3:.1f} {L:.1f}" {T}/>'
        if R.random() < 0.6:
            b += f'<path d="M{x+sway*0.4:.1f} {y+L*0.45:.1f} q{6+sway*0.2:.1f} 8 4 18" {D}/>'
        for k in range(R.randint(1, 3)):
            ly = y + L * R.uniform(0.3, 0.9); lx = x + sway * 0.35
            b += f'<path d="M{lx:.1f} {ly:.1f} q7 -6 12 0 q-6 5 -12 0 z" {S} stroke-width="1.2"/>'
    # cliff rim (soil band seen from the side) with grass overhang
    b += f'<path d="M{cx-rx:.1f} {cy:.1f} L{cx-rx:.1f} {cy+rim:.1f} A{rx:.1f} {ry:.1f} 0 0 0 {cx+rx:.1f} {cy+rim:.1f} L{cx+rx:.1f} {cy:.1f}" {S}/>'
    for i in range(70):
        a = math.pi * i / 69
        x = cx - rx * math.cos(a); y = cy + ry * math.sin(a) + 2
        b += f'<path d="M{x:.1f} {y:.1f} l2 7 l3 -6" {D}/>'
    b += f'<ellipse cx="{cx:.1f}" cy="{cy:.1f}" rx="{rx:.1f}" ry="{ry:.1f}" {S}/>'

    def at(u, v):
        return cx + u * rx, cy + v * ry

    # the street: two dashed edges and pebbles, so walkers stand on a road
    us = [i / 30 * 2 - 1 for i in range(31)]
    us[0], us[-1] = -0.985, 0.985
    road = [at(u, street_v(u)) for u in us]
    # the ends bend to the middle of the side, so a bridge's posts have
    # ground on both sides of the deck
    road[0], road[-1] = at(-0.985, 0.03), at(0.985, 0.03)
    for off in (-13, 13):
        d = 'M' + ' L'.join(f'{x:.1f} {y+off:.1f}' for x, y in road)
        b += f'<path d="{d}" {T} stroke-dasharray="14 7"/>'
    for x, y in road[2:-2:2]:
        b += f'<ellipse cx="{x+R.uniform(-8,8):.1f}" cy="{y+R.uniform(-5,5):.1f}" rx="3" ry="1.4" {D}/>'
    # grass tufts, kept off the road
    for _ in range(110):
        a = R.uniform(0, 2 * math.pi); r = math.sqrt(R.uniform(0.02, 0.92))
        u, v = r * math.cos(a), r * math.sin(a)
        if abs(v - street_v(u)) < 0.16:
            continue
        x, y = at(u, v)
        b += f'<path d="M{x:.1f} {y:.1f} l2 -5 l2 5 l2 -4" {D}/>'

    items = []
    problems = []
    def put(u, v, fn, *args, **kw):
        if v > street_v(u) - 0.2 and fn not in LOW:
            problems.append(f'{kind}: {fn.__name__} at {u},{v} stands on or in front of the street')
        if u * u + v * v > (0.95 if fn in LOW else 0.86):
            problems.append(f'{kind}: {fn.__name__} at {u},{v} is too close to the edge')
        x, y = at(u, v)
        items.append((v, g(x, y, fn(*args, **kw), PROP)))

    # stones from the street up to the landmark's door
    items.append((-1, path_stones([at(0, v) for v in (0.5, 0.32, 0.14, -0.04, -0.22)])))
    # shared dressing: a city block on every island
    common = [(-0.62, -0.62, tree_round, (1.3,)), (0.6, -0.66, tree_pine, (1.35,)), (-0.86, -0.2, tree_pine, (1.2,)),
              (0.88, -0.12, tree_round, (1.15,)), (-0.22, 0.4, lamp, (1.1,)), (0.22, 0.4, lamp, (1.1,)),
              (-0.7, 0.1, lamp, (1.0,)), (0.72, 0.12, lamp, (1.0,)), (-0.08, 0.9, flowers, (1.0,)),
              (0.3, 0.85, rock, (0.9,)), (-0.45, 0.8, flowers, (1.1,)), (0.55, 0.72, bush, (0.9,)), (-0.66, 0.6, rock, (0.8,)), (-0.3, 0.88, mushrooms, (1.0,)), (0.12, 0.93, flowers, (0.9,)),
              (-0.82, 0.45, mushrooms, (0.8,)), (0.4, 0.86, mushrooms, (0.9,))]
    theme = {
        'games': [(0.0, -0.6, castle, (1.25,)), (-0.42, -0.45, cottage, (1.0, 0)), (0.56, -0.28, tower, (1.0,)),
                  (-0.48, -0.02, arcade, (1.15,)), (-0.34, 0.02, arcade, (1.0,)), (0.46, 0.0, market_stall, (1.0,)),
                  (-0.6, 0.25, chest, (1.0,)), (0.6, 0.3, dice, (1.2,)), (0.68, 0.18, dice, (0.8,)),
                  (-0.2, 0.08, dummy, (1.0,)), (0.24, 0.12, signpost, ()), (0.3, -0.18, barrel, (1.0,)), (0.8, -0.35, tent, (0.9,))],
        'records': [(0.0, -0.58, stage, (1.25,)), (-0.45, -0.42, cottage, (1.0, 1)), (0.45, -0.45, cottage, (0.95, 0)),
                    (-0.5, 0.0, gramophone, (1.15,)), (0.48, -0.02, piano, (1.1,)), (-0.3, -0.12, speakers, (1.0,)),
                    (0.3, -0.15, speakers, (1.0,)), (-0.6, 0.28, vinyl_crate, (1.0,)), (0.62, 0.26, vinyl_crate, (0.9,)),
                    (0.2, 0.14, bench, (1.0,)), (-0.18, 0.1, signpost, ()), (0.8, -0.32, market_stall, (0.85,)), (0.66, 0.6, pond, (1.0,))],
        'dev': [(0.0, -0.58, workshop, (1.25,)), (-0.44, -0.44, tower, (0.95,)), (0.44, -0.44, cottage, (1.0, 1)),
                (-0.5, -0.02, server_rack, (1.15,)), (-0.38, 0.0, server_rack, (1.05,)), (0.46, 0.0, workbench, (1.15,)),
                (0.28, -0.18, robot, (1.05,)), (0.62, 0.28, crates, (1.0,)), (-0.62, 0.28, barrel, (1.0,)),
                (0.2, 0.14, signpost, ()), (-0.22, -0.16, barrel, (0.85,)), (-0.8, -0.38, tent, (0.85,))],
        'films': [(0.0, -0.6, cinema, (1.2,)), (-0.46, -0.4, cottage, (0.95, 0)), (0.5, -0.36, spotlight, (1.1,)),
                  (-0.48, -0.02, movie_camera, (1.15,)), (-0.3, 0.06, directors_chair, (1.0,)), (0.42, 0.02, popcorn_cart, (1.05,)),
                  (-0.6, 0.28, film_reels, (1.0,)), (0.62, 0.28, clapper, (1.2,)), (0.22, 0.14, signpost, ()),
                  (-0.18, -0.16, spotlight, (0.85,)), (0.8, -0.32, tent, (0.85,))],
        'studio': [(-0.05, -0.58, house, (1.3,)), (0.5, -0.42, windmill, (1.15,)), (-0.46, -0.42, cottage, (0.95, 1)),
                   (-0.5, 0.0, easel, (1.15,)), (-0.36, 0.14, paint_cans, (1.0,)), (0.44, 0.04, well, (1.05,)),
                   (0.62, 0.28, garden, (1.0,)), (-0.7, -0.08, fence, (4,)), (0.2, 0.16, mailbox, (1.2,)),
                   (-0.16, 0.12, bench, (1.0,)), (0.8, -0.32, market_stall, (0.85,)), (0.66, 0.6, pond, (1.0,))],
    }[kind]
    for u, v, fn, args in common + theme:
        put(u, v, fn, *args)
    if problems:
        raise ValueError('\n'.join(problems))
    # two locals resting off the street (the walkers are added by the page)
    for u, v, acc, face, flip in [(-0.06, 0.18, kind, 'sleepy', False), (0.56, 0.12, None, 'happy', True)]:
        x, y = at(u, v)
        items.append((v, g(x, y, sprite(ACC[acc], face, SPRITE, flip))))
    for _, m in sorted(items, key=lambda t: t[0]):
        b += m

    # waterfall: a stream leaves the pond, pours over the front rim and
    # falls down the rock face into a cloud of spray
    if kind in ('studio', 'records'):
        k = 1 / math.hypot(0.66, 0.6)
        x0, y0 = at(0.66, 0.6)
        ex, ey = at(0.66 * k, 0.6 * k)
        b += (f'<path d="M{x0+12:.1f} {y0-6:.1f} Q{ex-6:.1f} {ey-14:.1f} {ex-18:.1f} {ey+2:.1f} '
              f'Q{ex-22:.1f} {ey+rim*0.6:.1f} {ex-20:.1f} {ey+rim+6:.1f} L{ex+14:.1f} {ey+rim+6:.1f} '
              f'Q{ex+14:.1f} {ey+rim*0.5:.1f} {ex+12:.1f} {ey-2:.1f} Q{ex+10:.1f} {ey-16:.1f} {x0+40:.1f} {y0-2:.1f} Z" {S}/>')
        b += f'<path d="M{ex-12:.1f} {ey-6:.1f} q6 -4 12 0 M{ex-10:.1f} {ey+8:.1f} v12 M{ex+4:.1f} {ey+6:.1f} v14" {D}/>'
        fall = 230
        for i in range(6):
            xx = ex - 18 + i * 6.4
            spread = (i - 2.5) * 2.2
            b += f'<path d="M{xx:.1f} {ey+rim+6:.1f} q{spread*0.5:.1f} {fall*0.5:.1f} {spread:.1f} {fall+(i%2)*14:.1f}" {T if i in (0, 5) else D}/>'
        my = ey + rim + fall + 18
        b += (f'<path d="M{ex-40:.1f} {my:.1f} q-4 -14 10 -16 q4 -14 18 -8 q10 -12 22 0 q14 -4 16 10 q12 4 4 14 z" {S} stroke-width="1.8"/>')
        b += ''.join(f'<circle cx="{ex-30+i*14:.1f}" cy="{my+10+(i%2)*6:.1f}" r="{2+i%2}" {D}/>' for i in range(5))

    H = int(bottom + 90)
    meta = {
        'width': W + 2 * PADX, 'height': H,
        'ground': {'cx': round(cx, 1), 'cy': round(cy, 1), 'rx': round(rx, 1), 'ry': round(ry, 1)},
        'street': [[round(x, 1), round(y, 1)] for x, y in road],
        'sprite': SPRITE,
        'anchors': {'left': [round(road[0][0], 1), round(road[0][1], 1)], 'right': [round(road[-1][0], 1), round(road[-1][1], 1)]},
    }
    return b, meta


PROP = 1.6            # props are drawn at this scale on a 1000-wide island
SPRITE = 0.85 * PROP  # walkers in the city use the same size
LOW = set()  # filled after the prop functions exist (flat things may sit near the street)


def walker_sprites():
    """One <symbol> per walker look, used by the city component via <use>."""
    out = ''
    for name, acc, face in [('games', 'games', 'happy'), ('records', 'records', 'happy'), ('dev', 'dev', 'wonder'),
                            ('studio', 'studio', 'happy'), ('films', 'films', 'happy'), ('plain', None, 'wonder')]:
        out += f'<symbol id="walker-{name}" viewBox="-50 -90 100 100" overflow="visible">{sprite(ACC[acc], face, 1)}</symbol>'
    return f'<svg xmlns="http://www.w3.org/2000/svg">{dedupe_attrs(out)}</svg>\n'


def write_all():
    import json
    LOW.update({flowers, rock, bush, pond, mushrooms})
    meta_all = {}
    for i, kind in enumerate(['games', 'records', 'dev', 'studio', 'films']):
        body, meta = island(kind, 1000, seed=i + 3)
        meta_all[kind] = meta
        with open(os.path.join(OUT, f'island-{kind}.svg'), 'w') as f:
            f.write(svg(meta['width'], meta['height'], body, f'Wyspa {kind} - line art'))
    with open(os.path.join(OUT, 'walkers.svg'), 'w') as f:
        f.write(walker_sprites())
    target = os.path.join(HERE, '..', '..', 'src', 'components', 'world', 'island-meta.json')
    with open(target, 'w') as f:
        json.dump(meta_all, f, indent=1)
        f.write('\n')
    return list(meta_all)


if __name__ == '__main__':
    print(write_all())
