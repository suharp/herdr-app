#!/usr/bin/env python3
"""Cuts a bust portrait out of each class's idle frame so the sidebar faces match the banner sprites. Output: ../art/<class>-face.png"""
import os
from imgtools import *
ART = os.path.join(HERE, "..", "art")
for name in ("warrior", "mage", "rogue", "ranger", "cleric"):
    w, h, px = load(os.path.join(ART, f"{name}-0.png"))
    rows = [y for y in range(h) if any(px[y][x][3] > 20 for x in range(w))]
    top, bot = min(rows), max(rows) + 1; bh = bot - top
    side = int(bh * 0.5)
    band = [x for y in range(top, top + max(4, bh // 5)) for x in range(w) if px[y][x][3] > 20]
    cx = sum(band) // len(band)
    x0, y0 = max(0, cx - side // 2), top
    x0 = min(x0, w - side); y1 = min(h, y0 + side)
    resize(px, x0, y0, x0 + side, y1, 92, 92).save(f"{name}-face.png", 1)
    print(name, side)
