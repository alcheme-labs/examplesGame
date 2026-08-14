#!/usr/bin/env python3
"""Generate HUD and FX PNG assets for the Last Ignition combat canvas."""

from __future__ import annotations

import math
from pathlib import Path
from typing import Tuple

from PIL import Image, ImageDraw, ImageFilter

Color = Tuple[int, int, int, int]

ROOT = Path(__file__).resolve().parents[1]
OUT_DIR = ROOT / "public" / "assets" / "generated"
SOURCE_BUTTONS = OUT_DIR / "ui-buttons-icons.png"

INK: Color = (3, 12, 18, 255)
PANEL: Color = (11, 24, 33, 255)
PANEL_2: Color = (18, 38, 49, 255)
EDGE: Color = (140, 255, 200, 255)
BLUE: Color = (143, 199, 255, 255)
GOLD: Color = (255, 212, 121, 255)
EMBER: Color = (255, 161, 93, 255)
ALARM: Color = (255, 118, 118, 255)
RUST: Color = (124, 71, 45, 255)


def rgba(color: Color, alpha: int) -> Color:
    return (color[0], color[1], color[2], alpha)


def canvas(size: tuple[int, int]) -> Image.Image:
    return Image.new("RGBA", size, (0, 0, 0, 0))


def glow(base: Image.Image, layer: Image.Image, radius: float) -> None:
    base.alpha_composite(layer.filter(ImageFilter.GaussianBlur(radius)))
    base.alpha_composite(layer)


def save(img: Image.Image, name: str) -> None:
    img.save(OUT_DIR / name)


def notched_polygon(width: int, height: int, notch: int) -> list[tuple[int, int]]:
    return [
        (notch, 0),
        (width - notch, 0),
        (width, notch),
        (width, height - notch),
        (width - notch, height),
        (notch, height),
        (0, height - notch),
        (0, notch),
    ]


def panel(name: str, size: tuple[int, int], accent: Color = EDGE, hot: Color = GOLD) -> None:
    img = canvas(size)
    shine = canvas(size)
    d = ImageDraw.Draw(img)
    gd = ImageDraw.Draw(shine)
    w, h = size
    poly = notched_polygon(w - 8, h - 8, 18)
    poly = [(x + 4, y + 4) for x, y in poly]

    gd.rounded_rectangle((18, 18, w - 18, h - 18), radius=18, fill=rgba(accent, 34))
    gd.line((34, 16, w - 62, 16), fill=rgba(hot, 76), width=3)
    gd.line((58, h - 18, w - 42, h - 18), fill=rgba(accent, 58), width=3)
    glow(img, shine, 10)

    d.polygon(poly, fill=rgba(INK, 222), outline=rgba(accent, 112))
    d.line((28, 10, w - 72, 10), fill=rgba(hot, 132), width=3)
    d.line((42, h - 12, w - 42, h - 12), fill=rgba(accent, 88), width=2)
    d.rounded_rectangle((22, 24, w - 22, h - 24), radius=12, fill=rgba(PANEL, 168), outline=rgba((255, 255, 255, 255), 24), width=1)
    for x in (18, w - 34):
        d.rectangle((x, 26, x + 8, h - 28), fill=rgba(RUST, 86))
    for x, y in ((22, 20), (w - 26, 20), (22, h - 22), (w - 26, h - 22)):
        d.ellipse((x - 3, y - 3, x + 3, y + 3), fill=rgba(hot, 180))
    save(img, name)


def upgrade_card() -> None:
    img = canvas((260, 190))
    layer = canvas(img.size)
    d = ImageDraw.Draw(img)
    gd = ImageDraw.Draw(layer)
    poly = notched_polygon(252, 182, 22)
    poly = [(x + 4, y + 4) for x, y in poly]
    gd.polygon(poly, fill=rgba(EDGE, 34))
    glow(img, layer, 8)
    d.polygon(poly, fill=rgba((8, 18, 27, 255), 226), outline=rgba(GOLD, 128))
    d.rounded_rectangle((22, 24, 238, 166), radius=14, fill=rgba(PANEL, 186), outline=rgba(EDGE, 68), width=1)
    d.line((38, 18, 222, 18), fill=rgba(GOLD, 160), width=3)
    d.line((42, 172, 218, 172), fill=rgba(EDGE, 104), width=2)
    d.rectangle((30, 36, 36, 150), fill=rgba(RUST, 90))
    d.rectangle((224, 36, 230, 150), fill=rgba(RUST, 90))
    save(img, "ui-upgrade-card-frame.png")


def bar_shell(name: str, accent: Color) -> None:
    img = canvas((252, 28))
    layer = canvas(img.size)
    d = ImageDraw.Draw(img)
    gd = ImageDraw.Draw(layer)
    gd.rounded_rectangle((10, 8, 242, 22), radius=7, fill=rgba(accent, 68))
    glow(img, layer, 6)
    d.rounded_rectangle((4, 3, 248, 25), radius=9, fill=rgba((5, 12, 18, 255), 230), outline=rgba(accent, 116), width=2)
    d.rounded_rectangle((13, 8, 239, 20), radius=5, fill=rgba(PANEL_2, 150))
    d.line((20, 7, 230, 7), fill=rgba((255, 255, 255, 255), 30), width=1)
    d.line((18, 22, 232, 22), fill=rgba(RUST, 70), width=2)
    save(img, name)


def icon(name: str, color: Color, shape: str) -> None:
    img = canvas((44, 44))
    layer = canvas(img.size)
    d = ImageDraw.Draw(img)
    gd = ImageDraw.Draw(layer)
    gd.rounded_rectangle((6, 6, 38, 38), radius=10, fill=rgba(color, 70))
    glow(img, layer, 6)
    d.rounded_rectangle((5, 5, 39, 39), radius=10, fill=rgba(PANEL, 218), outline=rgba(color, 150), width=2)
    if shape == "heart":
        d.polygon([(22, 33), (10, 20), (12, 12), (20, 10), (22, 15), (24, 10), (32, 12), (34, 20)], fill=rgba(color, 220))
    elif shape == "bolt":
        d.polygon([(24, 8), (13, 24), (22, 23), (18, 36), (31, 18), (22, 20)], fill=rgba(color, 230))
    elif shape == "flame":
        d.polygon([(22, 7), (31, 20), (28, 32), (22, 37), (15, 32), (12, 22), (18, 18)], fill=rgba(color, 224))
    elif shape == "dash":
        d.polygon([(13, 23), (24, 10), (22, 20), (32, 20), (20, 34), (22, 25)], fill=rgba(color, 230))
    elif shape == "target":
        d.ellipse((12, 12, 32, 32), outline=rgba(color, 220), width=3)
        d.line((22, 7, 22, 15), fill=rgba(color, 220), width=2)
        d.line((22, 29, 22, 37), fill=rgba(color, 220), width=2)
        d.line((7, 22, 15, 22), fill=rgba(color, 220), width=2)
        d.line((29, 22, 37, 22), fill=rgba(color, 220), width=2)
    save(img, name)


def linear_fx(name: str, size: tuple[int, int], color: Color, core: Color = (255, 255, 255, 255)) -> None:
    img = canvas(size)
    d = ImageDraw.Draw(img)
    w, h = size
    cy = h // 2
    for spread, alpha in ((15, 28), (10, 52), (6, 96), (3, 180)):
        d.polygon([(8, cy), (w - 18, cy - spread), (w - 2, cy), (w - 18, cy + spread)], fill=rgba(color, alpha))
    d.line((10, cy, w - 8, cy), fill=rgba(core, 230), width=2)
    d.polygon([(w - 28, cy - 8), (w - 2, cy), (w - 28, cy + 8)], fill=rgba(color, 210))
    save(img, name)


def radial_fx(name: str, size: int, color: Color, rays: int, ring: bool = False) -> None:
    img = canvas((size, size))
    layer = canvas(img.size)
    d = ImageDraw.Draw(img)
    gd = ImageDraw.Draw(layer)
    c = size / 2
    if ring:
        for width, alpha, inset in ((8, 50, 18), (4, 120, 24), (2, 210, 30)):
            gd.ellipse((inset, inset, size - inset, size - inset), outline=rgba(color, alpha), width=width)
    else:
        gd.ellipse((size * 0.28, size * 0.28, size * 0.72, size * 0.72), fill=rgba(color, 95))
        for i in range(rays):
            a = math.tau * i / rays
            r0 = size * 0.16
            r1 = size * (0.34 + (i % 3) * 0.045)
            gd.line((c + math.cos(a) * r0, c + math.sin(a) * r0, c + math.cos(a) * r1, c + math.sin(a) * r1), fill=rgba(color, 150), width=3)
    glow(img, layer, 8)
    if ring:
        d.ellipse((28, 28, size - 28, size - 28), outline=rgba((255, 255, 255, 255), 130), width=2)
    else:
        d.ellipse((size * 0.4, size * 0.4, size * 0.6, size * 0.6), fill=rgba((255, 255, 255, 255), 228))
        for i in range(rays):
            a = math.tau * i / rays
            r0 = size * 0.15
            r1 = size * (0.4 + (i % 4) * 0.045)
            d.line((c + math.cos(a) * r0, c + math.sin(a) * r0, c + math.cos(a) * r1, c + math.sin(a) * r1), fill=rgba(color, 214), width=2)
    save(img, name)


def scorch() -> None:
    img = canvas((128, 72))
    d = ImageDraw.Draw(img)
    d.ellipse((12, 18, 116, 58), fill=(22, 12, 9, 90))
    d.ellipse((30, 24, 98, 52), fill=(80, 39, 23, 80))
    d.line((28, 39, 100, 33), fill=(255, 161, 93, 58), width=2)
    d.line((38, 47, 90, 43), fill=(140, 255, 200, 28), width=1)
    save(img, "fx-scorch-decal.png")


def crop_buttons() -> None:
    if not SOURCE_BUTTONS.exists():
        return
    sheet = Image.open(SOURCE_BUTTONS).convert("RGBA")
    crops = {
        "ui-button-launch.png": (6, 6, 146, 55),
        "ui-button-confirm.png": (6, 66, 146, 115),
        "ui-button-reroll.png": (6, 128, 146, 178),
    }
    for name, box in crops.items():
        save(sheet.crop(box), name)


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    panel("ui-combat-vitals-frame.png", (324, 116), EDGE, GOLD)
    panel("ui-combat-status-frame.png", (332, 132), BLUE, GOLD)
    upgrade_card()
    bar_shell("ui-bar-hull-frame.png", ALARM)
    bar_shell("ui-bar-shield-frame.png", BLUE)
    bar_shell("ui-bar-heat-frame.png", GOLD)
    bar_shell("ui-bar-dash-frame.png", EDGE)
    icon("ui-icon-heart.png", ALARM, "heart")
    icon("ui-icon-shield.png", BLUE, "bolt")
    icon("ui-icon-heat.png", EMBER, "flame")
    icon("ui-icon-dash.png", EDGE, "dash")
    icon("ui-icon-target.png", EDGE, "target")
    linear_fx("fx-rail-bolt.png", (96, 32), EDGE)
    linear_fx("fx-enemy-bolt.png", (88, 34), ALARM)
    linear_fx("fx-muzzle-flash.png", (92, 42), GOLD)
    linear_fx("fx-hit-slash.png", (90, 24), ALARM)
    radial_fx("fx-impact-core.png", 128, GOLD, 18)
    radial_fx("fx-shockwave-ring.png", 160, EDGE, 0, ring=True)
    radial_fx("fx-charge-halo.png", 144, BLUE, 0, ring=True)
    scorch()
    crop_buttons()
    print(f"Generated HUD/FX assets in {OUT_DIR}")


if __name__ == "__main__":
    main()
