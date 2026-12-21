#!/usr/bin/env python3
"""Draws the Guild's pixel art in code (no external assets) and writes PNGs, pre-scaled
with nearest-neighbor so Herdr never has to resample them. Run: python3 gen_art.py"""
import os, random, struct, zlib

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "art")
S = 3  # display scale of every sprite and of the background

def hexc(h, a=255):
    h = h.lstrip("#"); return (int(h[0:2],16), int(h[2:4],16), int(h[4:6],16), a)

class Img:
    def __init__(s, w, h): s.w, s.h = w, h; s.p = [[None]*w for _ in range(h)]
    def px(s, x, y, c):
        if 0 <= x < s.w and 0 <= y < s.h and c is not None: s.p[y][x] = hexc(c) if isinstance(c, str) else c
    def rect(s, x, y, w, h, c, shade=None):
        for j in range(h):
            for i in range(w):
                s.px(x+i, y+j, shade if shade and (i == w-1 or j == h-1) and w > 2 else c)
    def disc(s, cx, cy, r, c):
        for j in range(-r, r+1):
            for i in range(-r, r+1):
                if i*i + j*j <= r*r + r//2: s.px(cx+i, cy+j, c)
    def outline(s, col="#120d18"):
        o = [row[:] for row in s.p]
        for y in range(s.h):
            for x in range(s.w):
                if s.p[y][x] is None:
                    for dx, dy in ((1,0),(-1,0),(0,1),(0,-1)):
                        nx, ny = x+dx, y+dy
                        if 0 <= nx < s.w and 0 <= ny < s.h and s.p[ny][nx] is not None:
                            o[y][x] = hexc(col); break
        s.p = o
    def save(s, name, scale=S):
        W, H = s.w*scale, s.h*scale
        raw = bytearray()
        for y in range(H):
            raw.append(0)
            row = s.p[y//scale]
            for x in range(W):
                c = row[x//scale]; raw += bytes(c) if c else b"\0\0\0\0"
        def chunk(t, d): c = struct.pack(">I", len(d))+t+d; return c+struct.pack(">I", zlib.crc32(t+d) & 0xffffffff)
        png = b"\x89PNG\r\n\x1a\n"+chunk(b"IHDR", struct.pack(">IIBBBBB", W, H, 8, 6, 0, 0, 0))+chunk(b"IDAT", zlib.compress(bytes(raw), 9))+chunk(b"IEND", b"")
        os.makedirs(OUT, exist_ok=True); open(os.path.join(OUT, name), "wb").write(png)

SKIN, SKIN_D = "#f0c8a0", "#c9966f"

def base(im, dy, robe=None, legs=True, boots="#3a2a22", legc="#4a3a5a"):
    # head + legs shared by every adventurer; dy = breathing offset
    im.rect(8, 7+dy, 7, 6, SKIN, SKIN_D)
    im.px(12, 9+dy, "#1a1020"); im.px(13, 9+dy, "#1a1020")
    if legs:
        im.rect(8, 22, 3, 6, legc); im.rect(12, 22, 3, 6, legc)
        im.rect(8, 27, 4, 2, boots); im.rect(12, 27, 4, 2, boots)

def warrior(f):
    im = Img(24, 30); dy = f
    im.rect(5, 12+dy, 3, 13, "#8c1d2b", "#6a1420")                       # cape
    base(im, dy, legc="#59606f", boots="#2e2e3a")
    im.rect(7, 13+dy, 9, 9, "#aab4c8", "#7c869c")                        # plate
    im.rect(7, 19+dy, 9, 2, "#6a4a2a")                                   # belt
    im.rect(7, 4+dy, 9, 5, "#aab4c8", "#7c869c"); im.rect(7, 8+dy, 9, 1, "#7c869c")
    im.rect(11, 8+dy, 5, 1, "#10101a")                                   # visor slit
    im.rect(10, 1+dy, 3, 4, "#c0262d")                                   # plume
    im.rect(3, 14+dy, 5, 8, "#2a4c9a", "#1c3470"); im.rect(5, 16+dy, 1, 4, "#e0b24a")   # shield
    im.rect(17, 5+f, 2, 15, "#e4e9f2", "#9aa4b8"); im.rect(15, 19+f, 6, 2, "#e0b24a"); im.rect(17, 21+f, 2, 3, "#6a4a2a")  # sword
    im.rect(15, 15+dy, 3, 3, SKIN)
    im.outline(); return im

def rogue(f):
    im = Img(24, 30); dy = f
    im.rect(5, 13+dy, 3, 13, "#2a2038", "#1c1428")
    base(im, dy, legc="#2a2430", boots="#1a1418")
    im.rect(7, 13+dy, 9, 9, "#3a2c4c", "#281c38")
    im.rect(7, 18+dy, 9, 2, "#7a5a2a")
    im.rect(7, 4+dy, 9, 4, "#3a2c4c"); im.rect(6, 6+dy, 2, 7, "#3a2c4c")  # hood
    im.rect(8, 8+dy, 7, 5, SKIN, SKIN_D); im.rect(8, 8+dy, 7, 2, "#2a2038")  # mask shadow
    im.px(12, 10+dy, "#e0e0ff"); im.px(13, 10+dy, "#e0e0ff")
    im.rect(8, 12+dy, 7, 2, "#a02a3a")                                   # scarf
    im.rect(17, 14+f, 1, 6, "#d0d8e8"); im.rect(16, 19+f, 3, 1, "#e0b24a")
    im.rect(15, 16+dy, 2, 3, SKIN)
    im.outline(); return im

def mage(f):
    im = Img(24, 32); dy = f
    im.rect(6, 13+dy, 11, 16, "#3f4fc0", "#2a3590")                      # robe
    im.rect(6, 27, 11, 2, "#e0b24a")
    base(im, dy, legs=False)
    im.rect(7, 13+dy, 9, 3, "#5a6ad8"); im.rect(7, 19+dy, 9, 1, "#e0b24a")
    im.rect(6, 6+dy, 11, 2, "#2a3590"); im.rect(8, 3+dy, 7, 3, "#3f4fc0"); im.rect(10, 0+dy, 4, 3, "#3f4fc0", "#2a3590")  # hat
    im.px(11, 4+dy, "#ffe08a")
    im.rect(18, 4, 1, 25, "#7a5028")                                      # staff
    r = 2 if f == 0 else 3
    im.disc(18, 3, r, "#7af0ff"); im.px(18, 3, "#ffffff")
    im.rect(15, 15+dy, 3, 3, SKIN)
    im.outline(); return im

def ranger(f):
    im = Img(24, 30); dy = f
    im.rect(5, 12+dy, 3, 14, "#2e6a3c", "#1e4a2a")                       # cloak
    im.rect(5, 10+dy, 2, 8, "#7a5028")                                    # quiver
    im.px(5, 9+dy, "#e4e9f2"); im.px(6, 9+dy, "#e4e9f2")
    base(im, dy, legc="#5a4430", boots="#3a2a1c")
    im.rect(7, 13+dy, 9, 9, "#4a8a54", "#336a3c")
    im.rect(7, 19+dy, 9, 2, "#7a5028")
    im.rect(7, 4+dy, 9, 4, "#336a3c"); im.rect(6, 6+dy, 2, 6, "#336a3c")
    im.rect(8, 8+dy, 7, 5, SKIN, SKIN_D); im.px(12, 9+dy, "#1a1020"); im.px(13, 9+dy, "#1a1020")
    for i in range(10): im.px(18 + (1 if 2 < i < 7 else 0) - (1 if i in (0,9) else 0), 6+i+ (f if i in (4,5) else 0), "#9a6a3a")  # bow
    im.rect(17, 7, 1, 9, "#e8e0c8")                                       # string
    im.rect(15, 14+dy, 3, 3, SKIN)
    im.outline(); return im

def cleric(f):
    im = Img(24, 32); dy = f
    im.rect(6, 13+dy, 11, 16, "#eef0f8", "#bcc2d8")
    im.rect(6, 27, 11, 2, "#e0b24a")
    base(im, dy, legs=False)
    im.rect(7, 13+dy, 9, 3, "#ffffff"); im.rect(7, 19+dy, 9, 2, "#e0b24a")
    im.rect(7, 4+dy, 9, 4, "#eef0f8"); im.rect(6, 6+dy, 2, 7, "#eef0f8"); im.rect(7, 4+dy, 9, 1, "#e0b24a")
    im.rect(8, 8+dy, 7, 5, SKIN, SKIN_D); im.px(12, 9+dy, "#1a1020"); im.px(13, 9+dy, "#1a1020")
    im.rect(18, 4, 1, 25, "#e0b24a"); im.rect(16, 5, 5, 1, "#e0b24a"); im.rect(18, 2, 1, 5, "#e0b24a")
    if f: im.px(18, 4, "#fff6c0"); im.px(14, 2, "#fff6c0"); im.px(21, 6, "#fff6c0")
    else: im.px(20, 3, "#fff6c0"); im.px(16, 1, "#fff6c0")
    im.rect(15, 15+dy, 3, 3, SKIN)
    im.outline(); return im

def goblin(f):
    im = Img(26, 28); dy = f
    im.rect(9, 8+dy, 8, 8, "#5aa03c", "#3f7a2a")                          # head
    im.rect(5, 9+dy, 4, 3, "#5aa03c"); im.rect(17, 9+dy, 4, 3, "#5aa03c")  # ears
    im.px(11, 11+dy, "#ff3030"); im.px(14, 11+dy, "#ff3030")
    im.rect(11, 14+dy, 4, 1, "#e8e0c8")
    im.rect(8, 16+dy, 10, 7, "#7a5a32", "#5a3e22")                        # tunic
    im.rect(8, 22, 3, 5, "#4a6a30"); im.rect(15, 22, 3, 5, "#4a6a30")
    im.rect(7, 26, 4, 2, "#2a1a10"); im.rect(14, 26, 4, 2, "#2a1a10")
    im.rect(2, 8+f, 3, 14, "#7a5028"); im.rect(1, 6+f, 5, 4, "#9a6a3a")   # club
    im.rect(5, 17+dy, 3, 3, "#5aa03c")
    im.outline(); return im

def torch(f):
    im = Img(8, 22)
    im.rect(3, 8, 2, 14, "#6a4a2a"); im.rect(2, 8, 4, 2, "#3a3a46")
    h = 4 if f == 0 else 5
    im.rect(2, 8-h, 4, h, "#ff7a1a"); im.rect(3, 8-h+1, 2, h-1, "#ffd84a")
    im.px(3, 8-h-1, "#ff7a1a") if f else None
    return im

def glow():
    im = Img(40, 40)
    for r, a in ((19, 22), (14, 34), (9, 52)):
        for y in range(40):
            for x in range(40):
                if (x-20)**2 + (y-20)**2 <= r*r: im.p[y][x] = (255, 170, 70, a)
    return im

def crest():
    im = Img(28, 28)
    im.disc(14, 14, 13, "#3a2a14"); im.disc(14, 14, 11, "#1a1410")
    for a in range(0, 360, 6):
        import math
        im.px(int(14+12.5*math.cos(math.radians(a))), int(14+12.5*math.sin(math.radians(a))), "#e0b24a")
    im.rect(13, 14, 2, 10, "#e0b24a"); im.rect(11, 22, 6, 1, "#e0b24a")
    im.disc(14, 9, 6, "#e0b24a"); im.disc(10, 11, 3, "#c99a32"); im.disc(18, 11, 3, "#c99a32")
    im.disc(14, 8, 3, "#f3d27a"); im.px(12, 7, "#fff0b0")
    return im

def portrait(fn):
    full = fn(0); im = Img(14, 13)
    for y in range(13):
        for x in range(14): im.p[y][x] = full.p[y+1][x+4] if y+1 < full.h and x+4 < full.w else None
    return im

def background(W=300, H=56):
    im = Img(W, H); rnd = random.Random(7)
    bands = ["#080b22", "#0d1030", "#141640", "#1d1b4e", "#2a2160", "#3b2a6a"]
    for y in range(40):
        c = bands[min(len(bands)-1, y*len(bands)//40)]
        for x in range(W): im.px(x, y, c)
        if y % 5 == 4 and y < 35:
            for x in range(0, W, 2):
                if (x + y) % 4 == 0: im.px(x, y, bands[min(len(bands)-1, y*len(bands)//40 + 1)])
    for _ in range(60): im.px(rnd.randrange(W), rnd.randrange(30), rnd.choice(["#ffffff", "#c9d2ff", "#8f9bd8"]))
    im.disc(205, 12, 12, "#2a2a60"); im.disc(205, 12, 9, "#f4f1d8")
    for cx, cy in ((202, 9), (208, 14), (200, 15)): im.disc(cx, cy, 1, "#d8d4b8")
    # distant castle
    cs = "#16143a"; cx = 118
    im.rect(cx, 20, 64, 20, cs)
    for tx, th in ((cx-4, 26), (cx+14, 32), (cx+34, 38), (cx+52, 28)):
        im.rect(tx, 40-th+14, 12, th-14+12, cs)
        for k in range(0, 12, 4): im.rect(tx+k, 40-th+11, 3, 3, cs)
        im.rect(tx+5, 40-th+20, 2, 3, "#ffd84a")
    for k in range(0, 64, 6): im.rect(cx+k, 17, 4, 3, cs)
    im.rect(cx+28, 27, 8, 13, "#0c0a24")
    # tree line
    for tx in list(range(-4, 100, 11)) + list(range(206, W+8, 11)):
        h = rnd.randrange(12, 20)
        for k in range(h): im.rect(tx - k//3, 40-h+k, 2*(k//3)+3, 1, "#0b1d1f" if k % 2 else "#0e2428")
    for tx in list(range(2, 100, 17)) + list(range(212, W, 17)):
        h = rnd.randrange(16, 24)
        for k in range(h): im.rect(tx - k//3, 41-h+k, 2*(k//3)+3, 1, "#0a2a22" if k % 3 else "#0d3428")
    # hanging banners
    for bx in (62, 248):
        im.rect(bx-1, 6, 14, 1, "#6a4a2a")
        im.rect(bx, 7, 12, 17, "#1f5a3a", "#16442c"); im.rect(bx+3, 11, 6, 6, "#e0b24a"); im.rect(bx+5, 17, 2, 4, "#e0b24a")
        for k in range(3): im.rect(bx+k*4, 24, 4, 1+(k%2), "#16442c")
    # ground: grass edge + stone path
    for x in range(W): im.px(x, 40, "#2f6a34"); im.px(x, 41, "#1f4a26")
    for x in range(0, W, 3): im.px(x, 39, "#2f6a34") if (x*7) % 5 < 2 else None
    for y in range(42, H):
        for x in range(W):
            row = (y-42)//4; off = (row*7) % 12
            edge = (y-42) % 4 == 3 or (x+off) % 12 == 11
            im.px(x, y, "#1b1a26" if edge else ("#33303f" if (x*3+y*5) % 11 else "#3b3748"))
    for x in range(W): im.px(x, 42, "#4a465a")
    return im

def terr(kind):
    im = Img(12, 12)
    if kind == 0:   # forest
        for cx, top in ((3, 2), (8, 1)):
            for k in range(7): im.rect(cx - k//2, top + k, 2*(k//2)+1, 1, "#3f9a52" if k % 2 else "#58b86a")
            im.rect(cx, top + 7, 1, 3, "#7a5028")
    elif kind == 1:  # mountain
        for k in range(8): im.rect(6 - k//1 + 0, 3 + k, 2*k+1, 1, "#8a7fb8" if k > 2 else "#f0f0ff") if 6-k >= 0 else None
        for k in range(5): im.rect(9 - k//1, 6 + k, 2*k+1, 1, "#6a5f98") if 9-k >= 0 else None
    elif kind == 2:  # sky / cloud
        im.disc(4, 7, 3, "#bfe6ff"); im.disc(8, 6, 3, "#e8f6ff"); im.rect(2, 8, 8, 2, "#bfe6ff"); im.disc(8, 3, 1, "#ffe08a")
    else:            # ruins / tower
        im.rect(3, 4, 6, 7, "#7a7490", "#5a5470"); im.rect(3, 2, 2, 2, "#7a7490"); im.rect(7, 2, 2, 2, "#7a7490"); im.rect(5, 7, 2, 4, "#201c30")
    im.outline(); return im

if __name__ == "__main__":
    for n in range(4): terr(n).save(f"terr{n}.png", 3)
    background().save("bg.png")
    for name, fn in (("warrior", warrior), ("rogue", rogue), ("mage", mage), ("ranger", ranger), ("cleric", cleric), ("goblin", goblin)):
        for f in (0, 1): fn(f).save(f"{name}-idle{f}.png")
    for name, fn in (("warrior", warrior), ("rogue", rogue), ("mage", mage), ("ranger", ranger), ("cleric", cleric)):
        portrait(fn).save(f"{name}-face.png", 3)
    for f in (0, 1): torch(f).save(f"torch{f}.png")
    glow().save("glow.png", 4); crest().save("crest.png", 4)
    print("ok")
