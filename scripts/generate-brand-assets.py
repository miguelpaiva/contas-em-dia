#!/usr/bin/env python3
"""Gera ícone, splash e favicon light/dark do Contas em Dia."""

from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "assets" / "images"
PUBLIC = ROOT / "public"

LIGHT_PRIMARY = (14, 159, 119)  # #0E9F77
LIGHT_SOFT = (230, 247, 241)  # #E6F7F1
LIGHT_SOFT2 = (227, 247, 240)  # #E3F7F0
DARK_BG = (13, 20, 17)  # #0D1411
DARK_SURFACE = (22, 33, 29)  # #16211D
DARK_PRIMARY = (34, 197, 147)  # #22C593
WHITE = (255, 255, 255)


def draw_mark(draw, cx, cy, size, color, stroke_ratio=0.14):
    w = size
    stroke = max(2, int(size * stroke_ratio))
    x0 = cx - w * 0.28
    y0 = cy + w * 0.02
    x1 = cx - w * 0.06
    y1 = cy + w * 0.22
    x2 = cx + w * 0.32
    y2 = cy - w * 0.24
    draw.line([(x0, y0), (x1, y1)], fill=color, width=stroke)
    draw.line([(x1, y1), (x2, y2)], fill=color, width=stroke)
    r = max(1, stroke // 2)
    for x, y in ((x0, y0), (x1, y1), (x2, y2)):
        draw.ellipse([x - r, y - r, x + r, y + r], fill=color)


def draw_coin_check(
    draw, cx, cy, diameter, ring_color, fill_color, check_color, ring_width_ratio=0.08
):
    r = diameter / 2
    draw.ellipse([cx - r, cy - r, cx + r, cy + r], fill=ring_color)
    inner = r * (1 - ring_width_ratio * 2)
    draw.ellipse([cx - inner, cy - inner, cx + inner, cy + inner], fill=fill_color)
    draw_mark(draw, cx, cy, diameter * 0.72, check_color, stroke_ratio=0.13)


def make_app_icon(size=1024):
    img = Image.new("RGBA", (size, size), (*LIGHT_SOFT, 255))
    d = ImageDraw.Draw(img)
    pad = int(size * 0.08)
    d.rounded_rectangle(
        [pad, pad, size - pad, size - pad],
        radius=int(size * 0.22),
        fill=(*LIGHT_SOFT2, 255),
    )
    cx = cy = size // 2
    draw_coin_check(d, cx, cy, int(size * 0.56), LIGHT_PRIMARY, WHITE, LIGHT_PRIMARY)
    return img


def make_adaptive_foreground(size=1024):
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    cx = cy = size // 2
    draw_coin_check(d, cx, cy, int(size * 0.52), LIGHT_PRIMARY, WHITE, LIGHT_PRIMARY)
    return img


def make_adaptive_background(size=1024):
    return Image.new("RGBA", (size, size), (*LIGHT_SOFT, 255))


def make_monochrome(size=1024):
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    cx = cy = size // 2
    diameter = int(size * 0.52)
    r = diameter / 2
    stroke = max(4, int(size * 0.045))
    d.ellipse([cx - r, cy - r, cx + r, cy + r], outline=WHITE, width=stroke)
    draw_mark(d, cx, cy, diameter * 0.7, WHITE, stroke_ratio=0.14)
    return img


def make_splash_icon(size=512, dark=False):
    if dark:
        tile, primary, fill = DARK_SURFACE, DARK_PRIMARY, DARK_BG
    else:
        tile, primary, fill = LIGHT_SOFT, LIGHT_PRIMARY, WHITE
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    pad = int(size * 0.06)
    radius = int(size * 0.22)
    d.rounded_rectangle(
        [pad, pad, size - pad, size - pad], radius=radius, fill=(*tile, 255)
    )
    cx = cy = size // 2
    draw_coin_check(d, cx, cy, int(size * 0.58), primary, fill, primary)
    return img


def make_favicon(size=64, dark=False):
    if dark:
        bg, primary, fill = DARK_BG, DARK_PRIMARY, DARK_SURFACE
    else:
        bg, primary, fill = LIGHT_SOFT, LIGHT_PRIMARY, WHITE
    img = Image.new("RGBA", (size, size), (*bg, 255))
    d = ImageDraw.Draw(img)
    cx = cy = size // 2
    draw_coin_check(
        d, cx, cy, int(size * 0.72), primary, fill, primary, ring_width_ratio=0.1
    )
    return img


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    PUBLIC.mkdir(parents=True, exist_ok=True)

    make_app_icon(1024).save(OUT / "icon.png", "PNG", optimize=True)
    make_adaptive_foreground(1024).save(
        OUT / "android-icon-foreground.png", "PNG", optimize=True
    )
    make_adaptive_background(1024).save(
        OUT / "android-icon-background.png", "PNG", optimize=True
    )
    make_monochrome(1024).save(OUT / "android-icon-monochrome.png", "PNG", optimize=True)
    make_splash_icon(512, False).save(OUT / "splash-icon.png", "PNG", optimize=True)
    make_splash_icon(512, True).save(OUT / "splash-icon-dark.png", "PNG", optimize=True)
    make_favicon(48, False).save(OUT / "favicon.png", "PNG", optimize=True)
    make_favicon(48, True).save(OUT / "favicon-dark.png", "PNG", optimize=True)
    make_splash_icon(256, False).save(OUT / "logo.png", "PNG", optimize=True)
    make_splash_icon(256, True).save(OUT / "logo-dark.png", "PNG", optimize=True)

    for name in ("favicon.png", "favicon-dark.png"):
        (PUBLIC / name).write_bytes((OUT / name).read_bytes())

    print("Brand assets regenerated in assets/images and public/")


if __name__ == "__main__":
    main()
