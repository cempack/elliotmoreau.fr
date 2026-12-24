"""
The sea of clouds around a wrong address (src/components/apps/notfound).

    python3 clouds.py out-dir [scale]

Banks of cumulus that join up with themselves left to right, so a page can
let them drift for ever. Each is a block of air filled with billows (big
ones, smaller ones on those, smaller still on them), through which the
evening's light is followed cell by cell: once from the sun, low on the
left, once from the sky above, then once towards the eye. Only numpy.
"""

import sys
from pathlib import Path

import numpy as np
from PIL import Image

OUT = Path(sys.argv[1])
SCALE = float(sys.argv[2]) if len(sys.argv) > 2 else 1.0
# what each light brings (linear)
SUN = np.array([1.0, 0.56, 0.33]) * 1.75
SKY = np.array([0.36, 0.30, 0.66]) * 0.5
DEEP = np.array([0.26, 0.12, 0.33]) * 0.42


def billows(rng, W, D, H, n, r, flat):
    """spheres on spheres on spheres: x, y (depth), z (height), radius"""
    out = []

    def bud(p, R, kids, depth):
        out.append((*p, R))
        if depth == 0:
            return
        for _ in range(kids):
            # all over the side that is seen and the top, hardly any underneath
            v = rng.normal(size=3) + np.array([0, 0.55, 0.45])
            v /= np.linalg.norm(v)
            q = R * rng.uniform(0.3, 0.52)
            bud(p + v * (R - q * 0.35), q, 7, depth - 1)

    for i in range(n):
        R = r * rng.uniform(0.5, 1.2)
        bud(np.array([(i + rng.uniform(0.05, 0.95)) / n * W, D * rng.uniform(0.3, 0.55), H * flat + R * rng.uniform(-0.35, 0.3)]), R, 13, 2)
    # small ones all over the near slope
    for _ in range(n * 9):
        d = rng.uniform(0.35, 0.92)
        down = max(0, (d - 0.42) / 0.58) ** 2 * 0.55
        bud(np.array([rng.uniform(0, W), D * d, H * (flat * 0.8 - down)]), r * rng.uniform(0.16, 0.42), 9, 1)
    return out


def smooth_noise(rng, shape, cells):
    """a lattice of chance numbers, drawn out to `shape` so softly that the lattice doesn't show; joins up along x"""
    g = rng.random(cells).astype(np.float32)
    for ax, n in enumerate(shape):
        at = np.arange(n, dtype=np.float32) / n * cells[ax]
        i = at.astype(int)
        f = (at - i).reshape([-1 if k == ax else 1 for k in range(3)])
        w = ((1 - f) ** 3, 3 * f**3 - 6 * f**2 + 4, -3 * f**3 + 3 * f**2 + 3 * f + 1, f**3)
        g = sum(np.take(g, (i + k - 1) % cells[ax], ax) * (w[k] / 6) for k in range(4))
    return np.clip((g - 0.5) * 2.6 + 0.5, 0, 1)


def bank(seed, W, D, H, n, r, flat=0.3):
    rng = np.random.default_rng(seed)
    # how far inside a billow, in cells; the sea itself lies at the foot, gently uneven
    z = np.arange(H, dtype=np.float32)
    swell = smooth_noise(rng, (W, D, 1), (W // 60, D // 40, 2)) * H * 0.16
    near = np.clip((np.arange(D, dtype=np.float32) / D - 0.42) / 0.58, 0, 1)[None, :, None]
    # (and it rolls away under the eye, so that no wall of mist stands in front)
    field = np.maximum(-30.0, (H * flat * 0.8 + swell - z - near**2 * H * 0.55) * 0.8).astype(np.float32)
    for x, y, h, R in billows(rng, W, D, H, n, r, flat):
        k = int(R) + 6
        X, Y, Z = (np.arange(int(c) - k, int(c) + k + 1) for c in (x, y, h))
        Y, Z = Y[(Y >= 0) & (Y < D)], Z[(Z >= 0) & (Z < H)]
        if not len(Y) or not len(Z):
            continue
        d = np.sqrt((X - x)[:, None, None] ** 2 + (Y - y)[None, :, None] ** 2 + ((Z - h) * 1.1)[None, None, :] ** 2)
        at = np.ix_(X % W, Y, Z)
        field[at] = np.maximum(field[at], R - d)
    # puffs on everything, down to the size of a few cells
    for cell, deep in ((26, 9.0), (12, 5.0), (6, 2.6), (3, 1.2)):
        c = cell * SCALE
        v = smooth_noise(rng, field.shape, tuple(max(3, int(m / c)) for m in field.shape))
        field += (np.abs(v * 2 - 1) * -1.6 + 0.55) * deep * SCALE
    rho = np.clip(field / (5.5 * SCALE), 0, 1)
    rho = rho * rho * (3 - 2 * rho) * np.clip(z / (H * 0.1), 0, 1)

    # from the sun: along x, coming down a little and from slightly behind the eye
    dens = 0.115 / SCALE
    sun = np.zeros_like(rho)
    acc = np.zeros((D, H), np.float32)
    up, side = 0.42, -0.2

    def shift(a, by, ax):
        i = int(np.floor(by))
        f = by - i
        def roll(k):
            b = np.roll(a, k, ax)
            cut = [slice(None)] * 2
            if k:
                cut[ax] = slice(0, k) if k > 0 else slice(k, None)
                b[tuple(cut)] = 0
            return b
        return roll(i) * (1 - f) + roll(i + 1) * f

    for turn in range(2):
        for i in range(W):
            acc = shift(shift(acc, -up, 1), side, 0) * 0.9985 + rho[i] * dens
            if turn:
                sun[i] = acc
    # from above
    above = np.cumsum(rho[:, :, ::-1], 2)[:, :, ::-1] * dens
    lit = np.exp(-sun * 1.3) * 0.86 + np.exp(-sun * 0.2) * 0.2
    open_ = np.exp(-above * 0.30)
    edge = 1 - 0.4 * np.exp(-rho * 2.2)
    seen = np.ones((W, H), np.float32)
    light = np.zeros((W, H, 3), np.float32)
    for j in range(D - 1, -1, -1):
        a = 1 - np.exp(-rho[:, j] * dens * 3.4)
        w = (seen * a)[..., None]
        c = lit[:, j, :, None] * SUN * edge[:, j, :, None] + open_[:, j, :, None] * SKY + (1 - open_[:, j, :, None]) * DEEP
        light += w * c
        seen *= 1 - a
    alpha = 1 - seen
    rgb = light / np.maximum(alpha, 1e-4)[..., None]
    rgb = np.clip(rgb, 0, None)
    rgb = rgb / (1 + rgb * 0.16)
    srgb = np.where(rgb < 0.0031308, rgb * 12.92, 1.055 * np.maximum(rgb, 1e-6) ** (1 / 2.4) - 0.055)
    im = np.concatenate([srgb, alpha[..., None]], 2).transpose(1, 0, 2)[::-1]
    return Image.fromarray((np.clip(im, 0, 1) * 255 + 0.5).astype(np.uint8), "RGBA")


BANKS = {
    # name: seed, width, depth, height, how many big ones, how big
    "a": (7, 1536, 260, 440, 7, 108),
    "b": (21, 1280, 220, 280, 10, 60),
}

if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    for name, (seed, W, D, H, n, r) in BANKS.items():
        s = SCALE
        im = bank(seed, int(W * s), int(D * s), int(H * s), n, r * s)
        im.save(OUT / f"cloud-{name}.png")
        print(name, im.size)
