"""Draws the app icon and the pictures of the Windows installers from the TSS logo.

    python3 tss-desktop/src-tauri/installer/make.py      (needs Pillow)

Also writes the site's icons, which are the same picture. Picture sizes come
from Tauri's nsis and wix settings; both installers take only BMP.
"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

HERE = Path(__file__).parent
DESKTOP = HERE.parents[1]
ICONS = HERE.parent / "icons"
PUBLIC = DESKTOP.parent / "tss-website" / "public"
GREY, PAPER, TEXT = "#535353", "#f7f4ee", "#1a1a1a"
LOGO = Image.open(PUBLIC / "assets/Logo/Glowne/Two Steps Studio Bez Tła.png").convert("RGBA")
LOGO = LOGO.crop(LOGO.getbbox())
FONT = ImageFont.truetype(DESKTOP / "src" / "Metropolis-800.woff2", 22)


def paste_logo(img, width, centre_x, centre_y):
    logo = LOGO.resize((width, round(LOGO.height * width / LOGO.width)), Image.LANCZOS)
    img.paste(logo, (round(centre_x - logo.width / 2), round(centre_y - logo.height / 2)), logo)


def icon(size):
    s = size * 4
    img = Image.new("RGBA", (s, s))
    ImageDraw.Draw(img).rounded_rectangle((0, 0, s - 1, s - 1), s * 0.18, fill=GREY)
    # Small icons need every pixel for the feet.
    paste_logo(img, round(s * (0.94 if size <= 32 else 0.86)), s / 2, s / 2)
    return img.resize((size, size), Image.LANCZOS)


def save_ico(path, sizes):
    images = [icon(s) for s in sizes]
    images[-1].save(path, sizes=[(s, s) for s in sizes], append_images=images[:-1])


def sidebar(height):
    img = Image.new("RGB", (164, height), PAPER)
    paste_logo(img, 128, 82, 108)
    ImageDraw.Draw(img).multiline_text((82, 184), "Two Steps\nStudio", TEXT, FONT, "ma", 4, "center")
    return img


def strip(width, height, logo_width, right):
    img = Image.new("RGB", (width, height), "white")
    paste_logo(img, logo_width, width - right - logo_width / 2, height / 2)
    return img


for name, size in {"32x32": 32, "64x64": 64, "128x128": 128, "128x128@2x": 256, "icon": 512}.items():
    icon(size).save(ICONS / f"{name}.png")
save_ico(ICONS / "icon.ico", (16, 20, 24, 32, 48, 64, 256))
mac = [icon(s) for s in (16, 32, 64, 128, 256, 512, 1024)]
mac[-1].save(ICONS / "icon.icns", append_images=mac[:-1])
icon(192).save(DESKTOP / "src" / "logo.png")
for size in (192, 512):
    icon(size).save(PUBLIC / f"icon-{size}.png")
save_ico(PUBLIC / "favicon.ico", (16, 32, 48, 256))

strip(150, 57, 54, 6).save(HERE / "nsis-header.bmp")
sidebar(314).save(HERE / "nsis-sidebar.bmp")
strip(493, 58, 54, 10).save(HERE / "wix-banner.bmp")
dialog = Image.new("RGB", (493, 312), "white")
dialog.paste(sidebar(312))
dialog.save(HERE / "wix-dialog.bmp")
