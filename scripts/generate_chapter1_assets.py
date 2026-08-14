#!/usr/bin/env python3
"""Generate chapter 1 raster game props for Last Ignition.

The assets are deterministic transparent PNGs. They are intentionally painted as
shipping props, not concept art: strong silhouettes, readable at Phaser scale,
and a shared palette with the existing K-27 / foundry assets.
"""

from __future__ import annotations

import math
import random
from pathlib import Path
from typing import Iterable, Tuple

from PIL import Image, ImageDraw, ImageFilter

Color = Tuple[int, int, int, int]

ROOT = Path(__file__).resolve().parents[1]
OUT_DIR = ROOT / "public" / "assets" / "generated"

IRON: Color = (8, 16, 24, 255)
PANEL: Color = (17, 35, 48, 255)
PANEL_2: Color = (23, 48, 59, 255)
EDGE: Color = (140, 255, 200, 255)
BLUE: Color = (143, 199, 255, 255)
GOLD: Color = (255, 212, 121, 255)
EMBER: Color = (255, 161, 93, 255)
ALARM: Color = (255, 118, 118, 255)
RUST: Color = (132, 73, 45, 255)
SMOKE: Color = (97, 118, 126, 255)


def rgba(color: Color, alpha: int) -> Color:
    return (color[0], color[1], color[2], alpha)


def lerp(a: int, b: int, t: float) -> int:
    return int(a + (b - a) * t)


def mix(a: Color, b: Color, t: float, alpha: int | None = None) -> Color:
    return (
        lerp(a[0], b[0], t),
        lerp(a[1], b[1], t),
        lerp(a[2], b[2], t),
        a[3] if alpha is None else alpha,
    )


def canvas(size: Tuple[int, int]) -> Image.Image:
    return Image.new("RGBA", size, (0, 0, 0, 0))


def glow_layer(size: Tuple[int, int]) -> Image.Image:
    return Image.new("RGBA", size, (0, 0, 0, 0))


def composite_glow(base: Image.Image, layer: Image.Image, radius: float = 10.0) -> None:
    base.alpha_composite(layer.filter(ImageFilter.GaussianBlur(radius)))
    base.alpha_composite(layer)


def add_noise(img: Image.Image, seed: int, strength: int = 14, alpha_limit: int = 220) -> None:
    rng = random.Random(seed)
    px = img.load()
    width, height = img.size
    for _ in range(width * height // 4):
        x = rng.randrange(width)
        y = rng.randrange(height)
        r, g, b, a = px[x, y]
        if a <= 0:
            continue
        delta = rng.randrange(-strength, strength + 1)
        px[x, y] = (
            max(0, min(255, r + delta)),
            max(0, min(255, g + delta)),
            max(0, min(255, b + delta)),
            min(a, alpha_limit),
        )


def draw_rounded_panel(
    draw: ImageDraw.ImageDraw,
    box: Tuple[int, int, int, int],
    radius: int,
    fill: Color = PANEL,
    edge: Color = EDGE,
    fill_alpha: int = 226,
    edge_alpha: int = 130,
    width: int = 3,
) -> None:
    draw.rounded_rectangle(box, radius=radius, fill=rgba(fill, fill_alpha), outline=rgba(edge, edge_alpha), width=width)
    inset = (box[0] + 8, box[1] + 8, box[2] - 8, box[3] - 8)
    draw.rounded_rectangle(inset, radius=max(2, radius - 5), outline=rgba((255, 255, 255, 255), 22), width=1)


def draw_bolts(draw: ImageDraw.ImageDraw, points: Iterable[Tuple[int, int]], color: Color = GOLD) -> None:
    for x, y in points:
        draw.ellipse((x - 3, y - 3, x + 3, y + 3), fill=rgba(color, 185))
        draw.ellipse((x - 1, y - 1, x + 1, y + 1), fill=rgba((255, 255, 255, 255), 190))


def save(img: Image.Image, name: str, seed: int) -> None:
    add_noise(img, seed)
    img.save(OUT_DIR / name)


def gate(name: str, flip: bool = False, accent: Color = BLUE) -> None:
    img = canvas((192, 256))
    glow = glow_layer(img.size)
    gd = ImageDraw.Draw(glow)
    d = ImageDraw.Draw(img)

    gd.rounded_rectangle((42, 28, 150, 228), radius=26, fill=rgba(accent, 46))
    gd.rectangle((88, 54, 104, 204), fill=rgba(accent, 110))
    composite_glow(img, glow, 16)

    draw_rounded_panel(d, (40, 24, 152, 232), 28, fill=(15, 34, 43, 255), edge=accent, fill_alpha=226, edge_alpha=155, width=4)
    d.rounded_rectangle((66, 52, 126, 204), radius=18, fill=rgba((33, 65, 72, 255), 168))
    d.rounded_rectangle((78, 62, 114, 194), radius=10, fill=rgba((47, 88, 96, 255), 120))
    d.rectangle((88, 66, 104, 190), fill=rgba(accent, 132))
    d.rectangle((46, 72, 56, 184), fill=rgba(RUST, 120))
    d.rectangle((136, 72, 146, 184), fill=rgba(RUST, 120))
    for y in (52, 86, 172, 206):
        d.line((52, y, 140, y), fill=rgba((221, 239, 255, 255), 30), width=2)
    d.arc((18, 68, 88, 188), 96, 264, fill=rgba(accent, 96), width=3)
    d.arc((104, 68, 174, 188), -84, 84, fill=rgba(accent, 96), width=3)
    d.line((56, 216, 136, 216), fill=rgba(GOLD, 150), width=3)
    d.line((74, 206, 74, 226), fill=rgba(GOLD, 130), width=2)
    d.line((118, 206, 118, 226), fill=rgba(GOLD, 130), width=2)
    draw_bolts(d, [(54, 44), (138, 44), (54, 212), (138, 212)], accent)

    if flip:
        img = img.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
    save(img, name, 110 if not flip else 111)


def sync_bridge() -> None:
    img = canvas((512, 96))
    glow = glow_layer(img.size)
    gd = ImageDraw.Draw(glow)
    d = ImageDraw.Draw(img)

    gd.rounded_rectangle((24, 30, 488, 66), radius=17, fill=rgba(BLUE, 60))
    gd.line((54, 48, 458, 48), fill=rgba(EDGE, 100), width=5)
    composite_glow(img, glow, 12)

    draw_rounded_panel(d, (24, 26, 488, 70), 18, fill=(16, 32, 43, 255), edge=BLUE, fill_alpha=210, edge_alpha=112, width=3)
    d.rounded_rectangle((44, 36, 468, 60), radius=10, fill=rgba((31, 56, 65, 255), 128))
    for x in range(64, 452, 44):
        d.line((x, 34, x, 62), fill=rgba(BLUE, 84), width=3)
        d.line((x + 18, 39, x + 18, 57), fill=rgba((255, 255, 255, 255), 22), width=1)
    d.line((40, 47, 472, 47), fill=rgba(EDGE, 105), width=2)
    d.line((40, 54, 472, 54), fill=rgba(GOLD, 52), width=2)
    save(img, "prop-sync-bridge.png", 120)


def memory_shelves() -> None:
    img = canvas((256, 176))
    glow = glow_layer(img.size)
    gd = ImageDraw.Draw(glow)
    d = ImageDraw.Draw(img)

    gd.rounded_rectangle((22, 22, 234, 154), radius=18, fill=rgba(GOLD, 34))
    for x in (64, 104, 148, 190):
        gd.rectangle((x - 5, 44, x + 5, 132), fill=rgba(GOLD, 92))
    composite_glow(img, glow, 10)

    draw_rounded_panel(d, (20, 18, 236, 158), 18, fill=(28, 24, 23, 255), edge=GOLD, fill_alpha=226, edge_alpha=85, width=3)
    for row in range(3):
        y = 42 + row * 38
        d.rounded_rectangle((34, y, 222, y + 24), radius=7, fill=rgba((38, 38, 34, 255), 180), outline=rgba(GOLD, 50), width=1)
        for slot in range(7):
            x = 48 + slot * 25
            color = GOLD if (slot + row) % 3 else EDGE
            d.rounded_rectangle((x, y + 5, x + 9, y + 20), radius=3, fill=rgba(color, 130))
    d.rectangle((40, 30, 48, 146), fill=rgba(RUST, 120))
    d.rectangle((208, 30, 216, 146), fill=rgba(RUST, 120))
    draw_bolts(d, [(38, 34), (218, 34), (38, 144), (218, 144)])
    save(img, "prop-memory-shelves.png", 130)


def ash_well() -> None:
    img = canvas((192, 192))
    glow = glow_layer(img.size)
    gd = ImageDraw.Draw(glow)
    d = ImageDraw.Draw(img)

    gd.ellipse((34, 34, 158, 158), fill=rgba(EMBER, 52))
    gd.ellipse((62, 62, 130, 130), fill=rgba(GOLD, 120))
    composite_glow(img, glow, 18)

    d.ellipse((24, 24, 168, 168), fill=rgba((21, 25, 28, 255), 220), outline=rgba(EMBER, 130), width=5)
    d.ellipse((42, 42, 150, 150), fill=rgba((61, 38, 28, 255), 182), outline=rgba(GOLD, 92), width=3)
    for i in range(12):
        a = i * math.tau / 12
        x0 = 96 + math.cos(a) * 48
        y0 = 96 + math.sin(a) * 48
        x1 = 96 + math.cos(a) * 66
        y1 = 96 + math.sin(a) * 66
        d.line((x0, y0, x1, y1), fill=rgba(RUST, 120), width=4)
    d.polygon([(96, 62), (121, 87), (110, 125), (80, 127), (67, 88)], fill=rgba(GOLD, 178), outline=rgba((255, 245, 210, 255), 170))
    d.polygon([(96, 74), (110, 91), (104, 114), (86, 114), (80, 91)], fill=rgba(EDGE, 115))
    save(img, "prop-ash-well.png", 140)


def archive_lift() -> None:
    img = canvas((224, 160))
    glow = glow_layer(img.size)
    gd = ImageDraw.Draw(glow)
    d = ImageDraw.Draw(img)

    gd.rounded_rectangle((38, 44, 186, 126), radius=22, fill=rgba(EDGE, 50))
    gd.line((58, 82, 166, 82), fill=rgba(GOLD, 95), width=6)
    composite_glow(img, glow, 12)

    draw_rounded_panel(d, (34, 38, 190, 130), 22, fill=(18, 45, 45, 255), edge=EDGE, fill_alpha=224, edge_alpha=132, width=4)
    d.rounded_rectangle((58, 58, 166, 106), radius=12, fill=rgba((34, 69, 66, 255), 146), outline=rgba(GOLD, 98), width=2)
    d.rectangle((72, 76, 152, 88), fill=rgba(GOLD, 126))
    d.line((62, 114, 162, 114), fill=rgba((255, 255, 255, 255), 38), width=2)
    d.line((90, 64, 90, 102), fill=rgba(EDGE, 56), width=2)
    d.line((134, 64, 134, 102), fill=rgba(EDGE, 56), width=2)
    draw_bolts(d, [(52, 54), (172, 54), (52, 116), (172, 116)], EDGE)
    save(img, "prop-archive-lift.png", 150)


def ignition_tower() -> None:
    img = canvas((192, 288))
    glow = glow_layer(img.size)
    gd = ImageDraw.Draw(glow)
    d = ImageDraw.Draw(img)

    gd.rectangle((84, 34, 108, 240), fill=rgba(EMBER, 70))
    gd.ellipse((50, 22, 142, 118), fill=rgba(EMBER, 42))
    gd.ellipse((32, 132, 160, 262), fill=rgba(EDGE, 26))
    composite_glow(img, glow, 20)

    d.rounded_rectangle((52, 28, 140, 260), radius=26, fill=rgba((23, 32, 35, 255), 230), outline=rgba(EMBER, 150), width=5)
    d.rounded_rectangle((72, 54, 120, 228), radius=16, fill=rgba((54, 38, 31, 255), 190), outline=rgba(GOLD, 90), width=2)
    d.rectangle((86, 70, 106, 214), fill=rgba(EMBER, 158))
    d.rectangle((91, 62, 101, 226), fill=rgba((255, 236, 181, 255), 110))
    for y in (84, 126, 168, 210):
        d.line((58, y, 134, y), fill=rgba((255, 255, 255, 255), 32), width=2)
        d.line((68, y + 8, 124, y + 8), fill=rgba(RUST, 125), width=3)
    d.line((28, 246, 164, 246), fill=rgba(EDGE, 96), width=5)
    d.line((44, 258, 148, 258), fill=rgba(GOLD, 105), width=3)
    draw_bolts(d, [(66, 42), (126, 42), (66, 246), (126, 246)], EMBER)
    save(img, "prop-ignition-tower.png", 160)


def furnace_rails() -> None:
    img = canvas((384, 96))
    glow = glow_layer(img.size)
    gd = ImageDraw.Draw(glow)
    d = ImageDraw.Draw(img)

    gd.line((34, 34, 350, 34), fill=rgba(EMBER, 70), width=7)
    gd.line((34, 62, 350, 62), fill=rgba(EDGE, 58), width=5)
    composite_glow(img, glow, 10)

    d.rounded_rectangle((22, 24, 362, 72), radius=18, fill=rgba((21, 31, 36, 255), 205), outline=rgba(EMBER, 100), width=3)
    d.line((40, 36, 344, 36), fill=rgba(EMBER, 145), width=5)
    d.line((40, 60, 344, 60), fill=rgba(EDGE, 110), width=4)
    for x in range(56, 336, 40):
        d.line((x, 27, x + 16, 69), fill=rgba(SMOKE, 80), width=4)
    save(img, "prop-furnace-rails.png", 170)


def relay_station() -> None:
    img = canvas((256, 160))
    glow = glow_layer(img.size)
    gd = ImageDraw.Draw(glow)
    d = ImageDraw.Draw(img)

    gd.rounded_rectangle((34, 24, 222, 136), radius=28, fill=rgba(EDGE, 42))
    gd.ellipse((74, 34, 158, 118), fill=rgba(BLUE, 50))
    composite_glow(img, glow, 14)

    draw_rounded_panel(d, (28, 22, 228, 138), 26, fill=(19, 34, 42, 255), edge=EDGE, fill_alpha=218, edge_alpha=112, width=4)
    d.rounded_rectangle((54, 42, 130, 118), radius=18, fill=rgba((34, 62, 70, 255), 140), outline=rgba(BLUE, 86), width=2)
    d.rounded_rectangle((146, 48, 204, 112), radius=14, fill=rgba((44, 39, 35, 255), 140), outline=rgba(EMBER, 88), width=2)
    for y in (58, 80, 102):
        d.line((62, y, 120, y), fill=rgba(BLUE, 94), width=3)
        d.line((154, y, 196, y), fill=rgba(EMBER, 82), width=3)
    d.arc((80, 18, 176, 150), 210, 330, fill=rgba(EDGE, 92), width=3)
    draw_bolts(d, [(46, 42), (210, 42), (46, 118), (210, 118)], EDGE)
    save(img, "prop-relay-station.png", 180)


def cover_baffle() -> None:
    img = canvas((224, 144))
    glow = glow_layer(img.size)
    gd = ImageDraw.Draw(glow)
    d = ImageDraw.Draw(img)

    gd.rounded_rectangle((34, 22, 190, 122), radius=18, fill=rgba(EDGE, 30))
    composite_glow(img, glow, 9)
    d.rounded_rectangle((28, 24, 196, 124), radius=18, fill=rgba((15, 31, 38, 255), 222), outline=rgba(EDGE, 95), width=4)
    d.rounded_rectangle((48, 42, 176, 106), radius=14, fill=rgba((30, 60, 58, 255), 112), outline=rgba((255, 255, 255, 255), 26), width=1)
    d.line((48, 102, 176, 42), fill=rgba(EDGE, 72), width=4)
    d.rectangle((62, 46, 76, 102), fill=rgba(RUST, 100))
    d.rectangle((148, 46, 162, 102), fill=rgba(RUST, 100))
    draw_bolts(d, [(44, 40), (180, 40), (44, 108), (180, 108)], EDGE)
    save(img, "prop-cover-baffle-a.png", 190)


def cover_barricade() -> None:
    img = canvas((256, 128))
    glow = glow_layer(img.size)
    gd = ImageDraw.Draw(glow)
    d = ImageDraw.Draw(img)

    gd.rounded_rectangle((28, 32, 228, 100), radius=18, fill=rgba(ALARM, 30))
    composite_glow(img, glow, 9)
    d.rounded_rectangle((24, 30, 232, 102), radius=18, fill=rgba((37, 31, 31, 255), 220), outline=rgba(ALARM, 110), width=4)
    for x in range(44, 214, 38):
        d.polygon([(x, 34), (x + 20, 34), (x + 2, 98), (x - 18, 98)], fill=rgba(RUST, 136))
    d.line((38, 48, 218, 48), fill=rgba(GOLD, 88), width=3)
    d.line((38, 84, 218, 84), fill=rgba(EDGE, 64), width=3)
    draw_bolts(d, [(40, 44), (216, 44), (40, 90), (216, 90)], ALARM)
    save(img, "prop-cover-barricade-a.png", 191)


def memory_core() -> None:
    img = canvas((96, 96))
    glow = glow_layer(img.size)
    gd = ImageDraw.Draw(glow)
    d = ImageDraw.Draw(img)

    gd.polygon([(48, 8), (77, 33), (68, 72), (48, 88), (28, 72), (19, 33)], fill=rgba(GOLD, 118))
    gd.polygon([(48, 18), (66, 38), (60, 66), (48, 76), (36, 66), (30, 38)], fill=rgba(EDGE, 110))
    composite_glow(img, glow, 10)

    d.polygon([(48, 8), (77, 33), (68, 72), (48, 88), (28, 72), (19, 33)], fill=rgba(GOLD, 196), outline=rgba((255, 245, 210, 255), 215))
    d.polygon([(48, 20), (64, 40), (58, 65), (48, 75), (38, 65), (32, 40)], fill=rgba(EDGE, 128), outline=rgba(EDGE, 180))
    d.line((48, 12, 48, 85), fill=rgba((255, 255, 255, 255), 80), width=2)
    d.line((25, 34, 71, 34), fill=rgba((255, 255, 255, 255), 50), width=2)
    save(img, "pickup-memory-core.png", 200)


def scrap_shard(name: str, seed: int, accent: Color) -> None:
    rng = random.Random(seed)
    img = canvas((64, 64))
    glow = glow_layer(img.size)
    gd = ImageDraw.Draw(glow)
    d = ImageDraw.Draw(img)

    points = []
    for i in range(6):
        a = i * math.tau / 6 + rng.uniform(-0.22, 0.22)
        r = rng.uniform(16, 27)
        points.append((32 + math.cos(a) * r, 32 + math.sin(a) * r))
    gd.polygon(points, fill=rgba(accent, 95))
    composite_glow(img, glow, 7)
    d.polygon(points, fill=rgba(mix(RUST, accent, 0.45), 210), outline=rgba(accent, 210))
    d.line((24, 25, 44, 38), fill=rgba((255, 255, 255, 255), 92), width=2)
    d.ellipse((28, 28, 35, 35), fill=rgba(GOLD, 150))
    save(img, name, seed)


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    gate("prop-transfer-gate-left.png", flip=False, accent=BLUE)
    gate("prop-transfer-gate-right.png", flip=True, accent=BLUE)
    sync_bridge()
    memory_shelves()
    ash_well()
    archive_lift()
    ignition_tower()
    furnace_rails()
    relay_station()
    cover_baffle()
    cover_barricade()
    memory_core()
    scrap_shard("scrap-shard-a.png", 210, GOLD)
    scrap_shard("scrap-shard-b.png", 211, EDGE)
    scrap_shard("scrap-shard-c.png", 212, EMBER)
    print(f"Generated chapter 1 assets in {OUT_DIR}")


if __name__ == "__main__":
    main()
