#!/usr/bin/env python3
"""Turns the raw generated images in raw/ into game-ready PNGs in ../art/:
chroma-key background -> transparent, crop, area-downscale (no blur from the GPU sampler)."""
import os, struct, subprocess, sys, tempfile
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "tools"))
import gen_art as g
HERE = os.path.dirname(os.path.abspath(__file__)); RAW = os.path.join(HERE, "raw"); g.OUT = os.path.join(HERE, "..", "art")

def load(path):
    tmp = os.path.join(tempfile.gettempdir(), "herdr_gen.bmp")
    subprocess.run(["sips", "-s", "format", "bmp", path, "--out", tmp], check=True, capture_output=True)
    d = open(tmp, "rb").read()
    off = struct.unpack("<I", d[10:14])[0]; w, h = struct.unpack("<ii", d[18:26]); bpp = struct.unpack("<H", d[28:30])[0] // 8
    top_down = h < 0; h = abs(h); rowb = (w * bpp + 3) // 4 * 4
    px = [[None]*w for _ in range(h)]
    for y in range(h):
        r = y if top_down else h-1-y; base = off + r*rowb
        for x in range(w):
            i = base + x*bpp; px[y][x] = [d[i+2], d[i+1], d[i], d[i+3] if bpp == 4 else 255]
    return w, h, px

def key_out(w, h, px, tol=85):
    if px[0][0][3] < 200:                      # real transparency in the source: just use it
        for row in px:
            for p in row:
                if p[3] < 128: p[3] = 0
                else: p[3] = 255
        return
    bg = px[0][0][:3]
    dist = lambda p: ((p[0]-bg[0])**2 + (p[1]-bg[1])**2 + (p[2]-bg[2])**2) ** 0.5
    seen = [[False]*w for _ in range(h)]; stack = [(x, y) for x in range(w) for y in (0, h-1)] + [(x, y) for y in range(h) for x in (0, w-1)]
    while stack:
        x, y = stack.pop()
        if x < 0 or y < 0 or x >= w or y >= h or seen[y][x]: continue
        if dist(px[y][x]) > tol: continue
        seen[y][x] = True; px[y][x][3] = 0
        stack += [(x+1, y), (x-1, y), (x, y+1), (x, y-1)]
    # fringe: opaque pixels touching transparency that still lean toward the key colour
    for y in range(1, h-1):
        for x in range(1, w-1):
            if px[y][x][3] and dist(px[y][x]) < 150 and any(px[y+dy][x+dx][3] == 0 for dx, dy in ((1,0),(-1,0),(0,1),(0,-1))): px[y][x][3] = 0

def crop_box(w, h, px):
    xs = [x for y in range(h) for x in range(w) if px[y][x][3]]; ys = [y for y in range(h) for x in range(w) if px[y][x][3]]
    return min(xs), min(ys), max(xs)+1, max(ys)+1

def resize(px, x0, y0, x1, y1, ow, oh):
    sw, sh = x1-x0, y1-y0; im = g.Img(ow, oh)
    for oy in range(oh):
        ya, yb = y0 + oy*sh//oh, max(y0 + (oy+1)*sh//oh, y0 + oy*sh//oh + 1)
        for ox in range(ow):
            xa, xb = x0 + ox*sw//ow, max(x0 + (ox+1)*sw//ow, x0 + ox*sw//ow + 1)
            r = gg = b = a = n = 0
            for yy in range(ya, yb):
                row = px[yy]
                for xx in range(xa, xb):
                    p = row[xx]; n += 1
                    if p[3]: r += p[0]; gg += p[1]; b += p[2]; a += 255
            if a: k = a // 255; im.p[oy][ox] = (r//k, gg//k, b//k, min(255, a//n))
    return im

HEIGHTS = {"warrior": 230, "mage": 240, "rogue": 200, "ranger": 225, "cleric": 235, "goblin": 240}
for name, H in HEIGHTS.items():
    w, h, px = load(os.path.join(RAW, name + ".png")); key_out(w, h, px)
    x0, y0, x1, y1 = crop_box(w, h, px); ow = max(1, round((x1-x0) * H / (y1-y0)))
    resize(px, x0, y0, x1, y1, ow, H).save(f"{name}.png", 1); print(name, ow, H)

w, h, px = load(os.path.join(RAW, "bg.png"))
TW, TH = 1890, 380       # displayed at 945x190: stretched 1.4x so a normal window shows one castle
tile = resize(px, 0, 100, w, h, TW, TH); tile.save("scene0.png", 1)
flip = g.Img(TW, TH); flip.p = [row[::-1] for row in tile.p]; flip.save("scene1.png", 1)
print("bg ok")
