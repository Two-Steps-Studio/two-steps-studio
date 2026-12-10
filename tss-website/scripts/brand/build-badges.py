"""Builds the "Made by / Powered by Two Steps Studio" badges into public/badges/.

Text is converted to paths (Metropolis), so the SVGs look the same in an <img>
on any site, without the font installed. Run from tss-website/:

    pip install fonttools brotli uharfbuzz
    python3 scripts/brand/build-badges.py
"""

import re
from io import BytesIO
from pathlib import Path

import uharfbuzz as hb
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parents[2]
LOGO = ROOT / "public/assets/Logo/Two Steps Studio BN Inscape.svg"
FONTS = ROOT / "src/fonts/metropolis"
OUT = ROOT / "public/badges"

# Brand (memory: tss-brand): paper #f7f4ee, text #1a1a1a, corners 12 px.
THEMES = {
    "light": {"bg": "#f7f4ee", "border": "#1a1a1a26", "text": "#1a1a1a", "label": "#1a1a1ab3",
              "feet": "#8c8c8c", "lines": "#1bbdbd"},
    "dark": {"bg": "#1a1a1a", "border": "#f7f4ee26", "text": "#f7f4ee", "label": "#f7f4eeb3",
             "feet": "#a9a9a9", "lines": "#3cd5d3"},
}
LABELS = {"made-by": "Made by", "powered-by": "Powered by"}
NAME = "Two Steps Studio"

H, RADIUS, PAD_L, PAD_R, GAP = 44, 12, 12, 14, 10
MARK_H = 28
# Bounding box of the feet in the logo file (after its layer transform).
MARK_BOX = (272.069, 165.380, 821.195, 665.893)


def feet_shapes():
    """Gray soles/toes and coloured lines from the logo's "Main" layer, as SVG elements."""
    src = LOGO.read_text(encoding="utf-8")
    main = src[src.index('inkscape:label="Main"'):]
    gray, lines = [], []
    for tag, attrs in re.findall(r"<(path|ellipse)\b([^>]*)>", main):
        keep = dict(re.findall(r'\s(d|cx|cy|rx|ry|transform)="([^"]*)"', attrs))
        if tag == "path" and len(keep["d"]) < 50:  # a stray zero-length path in the source file
            continue
        el = f"<{tag}" + "".join(f' {k}="{v}"' for k, v in keep.items()) + "/>"
        fill = re.search(r"fill:(#[0-9a-f]+)", attrs).group(1)
        (gray if fill == "#a9a9a9" else lines).append(el)
    return gray, lines


def text_path(text, weight, size, x, baseline):
    """Shaped text (with kerning) as one SVG path `d`, and its advance width."""
    font_file = FONTS / f"Metropolis-{weight}.woff2"
    tt = TTFont(font_file)
    font = hb.Font(hb.Face(_ttf_bytes(tt)))
    buf = hb.Buffer()
    buf.add_str(text)
    buf.guess_segment_properties()
    hb.shape(font, buf, {"kern": True, "liga": True})
    upem = tt["head"].unitsPerEm
    scale = size / upem
    glyphs = tt.getGlyphSet()
    order = tt.getGlyphOrder()
    pen = SVGPathPen(glyphs, ntos=lambda v: f"{v:.2f}".rstrip("0").rstrip("."))
    cursor = 0
    for info, pos in zip(buf.glyph_infos, buf.glyph_positions):
        gx = x + (cursor + pos.x_offset) * scale
        glyphs[order[info.codepoint]].draw(TransformPen(pen, (scale, 0, 0, -scale, gx, baseline)))
        cursor += pos.x_advance
    return pen.getCommands(), cursor * scale


def _ttf_bytes(tt):
    """HarfBuzz needs plain TrueType/CFF bytes, not WOFF2."""
    buf = BytesIO()
    tt.flavor = None
    tt.save(buf)
    return buf.getvalue()


def badge(kind, theme):
    c = THEMES[theme]
    gray, lines = feet_shapes()
    bx, by, bw, bh = MARK_BOX
    s = MARK_H / bh
    mark_w = bw * s
    mx, my = PAD_L, (H - MARK_H) / 2
    tx = PAD_L + mark_w + GAP
    label_d, label_w = text_path(LABELS[kind], 500, 10.5, tx, 18.5)
    name_d, name_w = text_path(NAME, 700, 14.5, tx, 33)
    w = round(tx + max(label_w, name_w) + PAD_R)
    # The logo layer is translated by (0.254, -144.63) in the source file.
    feet_tf = f"translate({mx - bx * s:.3f} {my - by * s:.3f}) scale({s:.5f}) translate(0.25418 -144.63042)"
    title = f"{LABELS[kind]} {NAME}"
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{H}" viewBox="0 0 {w} {H}" '
        f'role="img" aria-label="{title}"><title>{title}</title>'
        f'<rect x=".5" y=".5" width="{w - 1}" height="{H - 1}" rx="{RADIUS - .5}" fill="{c["bg"]}" stroke="{c["border"]}"/>'
        f'<g transform="{feet_tf}">'
        f'<g fill="{c["feet"]}">{"".join(gray)}</g>'
        f'<g fill="{c["lines"]}">{"".join(lines)}</g></g>'
        f'<path fill="{c["label"]}" d="{label_d}"/>'
        f'<path fill="{c["text"]}" d="{name_d}"/></svg>\n'
    )


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    for kind in LABELS:
        for theme in THEMES:
            (OUT / f"{kind}-{theme}.svg").write_text(badge(kind, theme), encoding="utf-8")
            print(f"public/badges/{kind}-{theme}.svg")
