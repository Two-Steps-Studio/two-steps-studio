"""Draws the pictures of the Windows installers (NSIS and MSI) from the app icon.

    python3 tss-desktop/src-tauri/installer/make.py      (needs Pillow)

Sizes come from Tauri's nsis and wix settings; both installers take only BMP.
"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

HERE = Path(__file__).parent
PAPER, TEXT = "#f7f4ee", "#1a1a1a"
ICON = Image.open(HERE.parent / "icons" / "icon.png").convert("RGBA")
FONT = ImageFont.truetype(HERE.parents[1] / "src" / "Metropolis-800.woff2", 22)


def paste_icon(img, size, x, y):
    small = ICON.resize((size, size), Image.LANCZOS)
    img.paste(small, (x, y), small)


def sidebar(height):
    img = Image.new("RGB", (164, height), PAPER)
    paste_icon(img, 96, 34, 56)
    ImageDraw.Draw(img).multiline_text((82, 172), "Two Steps\nStudio", TEXT, FONT, "ma", 4, "center")
    return img


def strip(width, height, icon, right):
    img = Image.new("RGB", (width, height), "white")
    paste_icon(img, icon, width - icon - right, (height - icon) // 2)
    return img


strip(150, 57, 45, 6).save(HERE / "nsis-header.bmp")
sidebar(314).save(HERE / "nsis-sidebar.bmp")
strip(493, 58, 44, 10).save(HERE / "wix-banner.bmp")
dialog = Image.new("RGB", (493, 312), "white")
dialog.paste(sidebar(312))
dialog.save(HERE / "wix-dialog.bmp")
