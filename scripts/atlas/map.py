#!/usr/bin/env python3
"""
The printed world of the Atlas: what is on the globe, on the wall map and,
for whoever can't run the room, on the chart that takes their place.

    python3 scripts/atlas/map.py [folder to keep the downloads in]

Writes
  public/room/t-world.webp    2048 x 1024, lossless. Red: how far the coast is
                              (128 is on it, more is inland), green: how near a
                              border is, blue: the number of the country. The
                              shader (atlas/world/print.ts) draws the lines from
                              these distances, so they are sharp however close
                              you come, for the price of one picture.
  public/room/t-ground.webp   the same size. Red: slopes, lit from the north-west,
                              green: height above and depth below the sea.
  public/room/t-earth.webp    what the room's model shows until those are there.
  public/studio/chart.webp    the wall map, for `?room=off`.
  src/components/apps/atlas/world/countries.ts

Outlines: Natural Earth 1:50m (public domain). Heights: AWS Terrain Tiles
(Terrarium; SRTM, GMTED2010, ETOPO1 and others, (c) Mapzen and its sources).
"""
import json, math, os, sys, urllib.request
import numpy as np
from PIL import Image, ImageDraw

Image.MAX_IMAGE_PIXELS = None
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..")
KEEP = sys.argv[1] if len(sys.argv) > 1 else "/tmp/atlas-map"
NE = "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/"
TILES = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/3/"
W, H = 2048, 1024
K = 4  # how much finer the outlines are drawn before distances are measured
REACH = 12.5  # texels


def fetch(url, name):
    p = os.path.join(KEEP, name)
    if not os.path.exists(p):
        os.makedirs(os.path.dirname(p), exist_ok=True)
        urllib.request.urlretrieve(url, p)
    return p


def rings(g):
    for poly in g["coordinates"] if g["type"] == "MultiPolygon" else [g["coordinates"]]:
        yield poly


def spot(x, y, k=K):
    return ((x + 180) / 360 * W * k, (90 - y) / 180 * H * k)


# ── who owns what ──
geo = json.load(open(fetch(NE + "ne_50m_admin_0_countries.geojson", "ne_50m_admin_0_countries.geojson")))
lakes = json.load(open(fetch(NE + "ne_50m_lakes.geojson", "ne_50m_lakes.geojson")))
isos, tints, shapes = ["--"], [0], []
for f in geo["features"]:
    p = f["properties"]
    iso = next((v for v in (p.get("ISO_A2_EH"), p.get("ISO_A2")) if v and v != "-99"), "--")
    if iso == "--" or iso not in isos:
        isos.append(iso)
        tints.append(int(p["MAPCOLOR7"]))
    n = len(isos) - 1 if iso == "--" else isos.index(iso)
    for poly in rings(f["geometry"]):
        r = poly[0]
        shapes.append((abs(sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(r, r[1:]))), n, r))
ids = Image.new("L", (W * K, H * K), 0)
d = ImageDraw.Draw(ids)
# (the largest first: a country inside another one lies over it)
for _, n, r in sorted(shapes, key=lambda s: -s[0]):
    d.polygon([spot(*q[:2]) for q in r], fill=n)
for f in lakes["features"]:
    if (f["properties"].get("scalerank") or 9) <= 1:
        for poly in rings(f["geometry"]):
            d.polygon([spot(*q[:2]) for q in poly[0]], fill=0)
fine = np.asarray(ids)
print("countries", len(isos))


def near(pts):
    """distance from every texel to the nearest of these points, in texels at the equator"""
    out = np.full(W * H, 99.0, np.float32)
    y, x = pts
    for y0 in range(0, H, 16):
        m = (y >= y0) & (y < y0 + 16)
        if not m.any():
            continue
        px, py = x[m], y[m]
        c = math.cos(math.radians(90 - (y0 + 8) / H * 180))
        r = int(math.ceil(REACH))
        s = min(W // 2, int(math.ceil(REACH / max(c, 0.02))))
        bx, by = np.floor(px).astype(int), np.floor(py).astype(int)
        for dy in range(-r, r + 1):
            ty = by + dy
            ok = (ty >= 0) & (ty < H)
            vy = (ty + 0.5 - py) ** 2
            for dx in range(-s, s + 1):
                dd = vy + ((bx + dx + 0.5 - px) * c) ** 2
                q = ok & (dd < (REACH + 0.5) ** 2)
                if q.any():
                    np.minimum.at(out, ty[q] * W + (bx[q] + dx) % W, dd[q])
    return np.sqrt(out).reshape(H, W)


def between(a, b, axis, keep):
    """middle of every edge between two fine cells that `keep` says yes to, in texels"""
    y, x = np.nonzero(keep(a, b))
    y, x = y.astype(np.float32), x.astype(np.float32)
    return ((y + 0.5) / K, (x + 1) / K) if axis else ((y + 1) / K, (x + 0.5) / K)


cut = os.path.join(KEEP, "near.npz")
if os.path.exists(cut):
    z = np.load(cut)
    coast, border = z["coast"], z["border"]
else:
    right = np.roll(fine, -1, 1)
    low = np.vstack([fine[1:], fine[-1:]])
    shore = lambda a, b: (a > 0) != (b > 0)
    line = lambda a, b: (a > 0) & (b > 0) & (a != b)
    join = lambda k: tuple(np.concatenate(v) for v in zip(between(fine, right, 1, k), between(fine, low, 0, k)))
    coast, border = near(join(shore)), near(join(line))
    np.savez(cut, coast=coast, border=border)
own = fine[K // 2 :: K, K // 2 :: K].copy()
land = own > 0


def soften(a):
    # the outlines were measured from a grid: take its teeth off
    p = np.pad(a, 1, mode="edge")
    return (p[1:-1, 1:-1] * 4 + p[:-2, 1:-1] * 2 + p[2:, 1:-1] * 2 + p[1:-1, :-2] * 2 + p[1:-1, 2:] * 2 + p[:-2, :-2] + p[:-2, 2:] + p[2:, :-2] + p[2:, 2:]) / 16


signed = soften(np.where(land, 1, -1) * np.minimum(coast, REACH))
border = soften(np.minimum(border, 10))
# the sea along a coast knows whose coast it is, so no colour bleeds in at the edge
for _ in range(4):
    for ax, by in ((0, 1), (0, -1), (1, 1), (1, -1)):
        n = np.roll(own, by, ax)
        own = np.where(own == 0, n, own)
red = np.clip(128 + signed * 10, 0, 255).round()
green = np.clip(255 - border * 25, 0, 255).round()
Image.fromarray(np.dstack([red, green, own]).astype(np.uint8)).save(f"{ROOT}/public/room/t-world.webp", lossless=True, quality=100, method=6, exact=True)

# ── the ground ──
N = 2048
merc = np.zeros((N, N), np.float32)
for ty in range(8):
    for tx in range(8):
        a = np.asarray(Image.open(fetch(f"{TILES}{tx}/{ty}.png", f"tiles/{tx}-{ty}.png")).convert("RGB"), np.float32)
        merc[ty * 256 : ty * 256 + 256, tx * 256 : tx * 256 + 256] = a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768
lat = np.radians(90 - (np.arange(H) + 0.5) / H * 180)
row = (1 - np.log(np.tan(np.pi / 4 + np.clip(lat, -1.483, 1.483) / 2)) / np.pi) / 2 * N - 0.5
r0 = np.clip(np.floor(row).astype(int), 0, N - 2)
t = np.clip(row - r0, 0, 1)[:, None]
high = merc[r0] * (1 - t) + merc[r0 + 1] * t
gx = (np.roll(high, -1, 1) - np.roll(high, 1, 1)) / np.maximum(np.cos(lat), 0.15)[:, None]
gy = np.vstack([high[1:], high[-1:]]) - np.vstack([high[:1], high[:-1]])
slope = np.where(land, 1.0, 0.45) * (gx + gy) / 2
slope[(abs(lat) > math.radians(84.5))] = 0  # the tiles stop at 85 degrees
lit = np.clip(128 + 118 * np.tanh(slope / 900), 0, 255)
deep = np.where(high >= 0, 128 + 127 * np.sqrt(np.clip(high / 6000, 0, 1)), 128 - 127 * np.sqrt(np.clip(-high / 7000, 0, 1)))
ground = np.dstack([lit, deep, lit]).astype(np.uint8)
Image.fromarray(ground).save(f"{ROOT}/public/room/t-ground.webp", quality=72, method=6)

# ── the same ink as the shader's (world/print.ts), for the two pictures that stand in for it ──
PALE = ["#e8d8ac", "#e6cf98", "#d8d3a0", "#ebd3b0", "#dccfa8", "#e3dbb4", "#d9c795", "#e4d2a6"]
rgb = lambda h: [int(h[i : i + 2], 16) / 255 for i in (1, 3, 5)]
palette = np.array([rgb("#f3eee0") if iso in ("AQ", "GL") else rgb(PALE[t]) for iso, t in zip(isos, tints)], np.float32)
step = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))


def pick(a, x, y):
    x0, y0 = np.floor(x - 0.5).astype(int), np.floor(y - 0.5).astype(int)
    fx, fy = (x - 0.5 - x0), (y - 0.5 - y0)
    g = lambda i, j: a[np.clip(j, 0, H - 1), i % W].astype(np.float32)
    return (g(x0, y0) * (1 - fx) + g(x0 + 1, y0) * fx) * (1 - fy) + (g(x0, y0 + 1) * (1 - fx) + g(x0 + 1, y0 + 1) * fx) * fy


def world(lon, lat, p):
    """what the shader's world() says, seen from where a pixel is `p` texels"""
    x, y = (lon + 180) / 360 * W % W, (90 - lat) / 180 * H
    s, b = (pick(red, x, y) - 128) / 10, (255 - pick(green, x, y)) / 25
    lit_, g = pick(lit, x, y) / 255, pick(deep, x, y) / 255
    mix = lambda a, b, t: np.asarray(a, np.float32) * (1 - t[..., None]) + np.asarray(b, np.float32) * t[..., None]
    ones = np.ones(x.shape, np.float32)
    sea = mix(ones[..., None] * [0.545, 0.745, 0.745], [0.30, 0.545, 0.625], step(-0.5, 7, -s))
    sea = mix(sea, [0.225, 0.44, 0.55], step(0.35, 0.95, 1 - g * 2))
    waves = sum((1 - step(np.maximum(0.5 * p, 0.05), 1.5 * p, abs(-s - k * 1.35 - k * k * 0.22))) * (0.62 - k * 0.12) for k in (1, 2, 3, 4))
    sea = mix(sea, [0.17, 0.36, 0.45], waves * (s < 0) * 0.75 * (1 - step(0.45, 1.1, p)))
    sea *= (0.93 + 0.14 * lit_)[..., None]
    c = sum(palette[own[np.clip((y + dy).astype(int), 0, H - 1), (x + dx).astype(int) % W]] for dx, dy in ((-0.36, -0.2), (0.36, 0.2), (0.2, -0.36), (-0.2, 0.36))) / 4
    c = mix(c, c * c * 1.02, (1 - step(0.4, 3.4, np.minimum(b, np.maximum(s, 0)))) * 0.55)
    c *= (0.7 + 0.6 * lit_)[..., None]
    c = mix(c, [0.96, 0.945, 0.9], step(0.86, 0.97, g) * 0.6)
    line = np.maximum(0.42 * p, 0.1)
    c = mix(c, [0.44, 0.27, 0.2], (1 - step(line, line + p, b)) * 0.62)
    o = mix(sea, [0, 0, 0], step(-0.5 * p, 0.5 * p, s)) + mix(np.zeros_like(c), c, step(-0.5 * p, 0.5 * p, s))
    ink = np.maximum(0.6 * p, 0.12)
    return mix(o, [0.27, 0.18, 0.17], (1 - step(ink, ink + p, abs(s))) * 0.86)


def keep(a, path, q):
    Image.fromarray((np.clip(a, 0, 1) * 255).round().astype(np.uint8)).save(f"{ROOT}/public/{path}.webp", quality=q, method=6)


ew, eh = 1024, 512
lon, lat = np.meshgrid((np.arange(ew * 2) + 0.5) / ew * 180 - 180, 90 - (np.arange(eh * 2) + 0.5) / eh * 90)
big = world(lon, lat, np.maximum(np.cos(np.radians(lat)), 0.1))
keep(big.reshape(eh, 2, ew, 2, 3).mean((1, 3)), "room/t-earth", 80)

# the sheet's sizes: atlas/world/sheet.ts
SW, SH, LEFT, LOW, RIGHT, TOP, MID, SOUTH = 1.4, 0.88, 0.045, 0.105, 1.355, 0.845, 11, -1.2
cw = 1680
ch = round(cw * SH / SW)
px, py = np.meshgrid((np.arange(cw) + 0.5) / cw * SW, SH - (np.arange(ch) + 0.5) / ch * SH)
scale = (RIGHT - LEFT) / (2 * math.pi)
lat = np.degrees(np.arctan(np.sinh((py - LOW) / scale + SOUTH)))
lon = np.degrees((px - (LEFT + RIGHT) / 2) / scale) + MID
o = world((lon + 180) % 360 - 180, lat, W / cw * np.cos(np.radians(lat)))
paper, dark = np.array([0.95, 0.905, 0.8]), np.array([0.2, 0.13, 0.16])
qx, qy = np.maximum(LEFT - px, px - RIGHT), np.maximum(LOW - py, py - TOP)
out = np.maximum(qx, qy)
o[out > 0] = paper
along = np.where(qx > qy, py - LOW, px - LEFT)
o[(out > 0) & (out < 0.0085) & (abs(along / (RIGHT - LEFT) * 12 % 1 - 0.5) > 0.25)] = dark
for r in (0, 0.0085, 0.0135):
    o[abs(out - r) < 0.0006] = dark
keep(o, "studio/chart", 82)

body = "/** written by scripts/atlas/map.py: whose number is which in t-world.webp, and a colour (1 to 7) that differs from every neighbour's */\n"
body += f'export const COUNTRIES = "{" ".join(isos)}".split(" ");\nexport const TINTS = "{"".join(str(t) for t in tints)}";\n'
os.makedirs(f"{ROOT}/src/components/apps/atlas/world", exist_ok=True)
open(f"{ROOT}/src/components/apps/atlas/world/countries.ts", "w").write(body)

for f in ("room/t-world", "room/t-ground", "room/t-earth", "studio/chart"):
    print(f, os.path.getsize(f"{ROOT}/public/{f}.webp") // 1024, "KB")
