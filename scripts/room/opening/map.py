"""Where every grain of the opening belongs, and when it is called: public/room/o-{wide,tall}-{day,night}.webp.

    python3 scripts/room/opening/map.py <folder>

<folder> holds what map.mjs read from the live room (positions and object numbers behind each pixel of the
home photos). One picture per shape: red is how near the thing is (0: outside the window), green is when it
comes, object by object, each from the ground up. Also writes data.json, the two cameras.
"""
import json
import os
import sys

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, maximum_filter

SRC = sys.argv[1]
HERE = os.path.dirname(os.path.abspath(__file__))
NEAR, FAR = 1.2, 10
# what, its boxes in the room (x0 x1 y0 y1 z0 z1) or its node names, when it starts, how long it takes
THINGS = [
    ("rug", ["rug", "ball"], 0.0, 0.09),
    ("poupie", ["dog", "doghead", "eyeL", "eyeR", "earL", "earR", "lidL", "lidR", "collar", "tail", "dogsleep"], 0.09, 0.05),
    ("chair", ["prop.mid_century_lounge_chair"], 0.15, 0.07),
    ("table", ["prop.croissant", (-1.25, -0.6, 0.01, 0.75, 1.7, 2.5)], 0.21, 0.04),
    ("plant", ["prop.potted_plant_02"], 0.24, 0.05),
    ("desk", [(0.72, 2.95, 0.78, 0.835, 0, 0.95), (0.72, 1.18, 0.01, 0.8, 0, 0.95), (2.25, 2.95, 0.01, 0.8, 0, 0.85)], 0.28, 0.06),
    ("typewriter", ["typewriter", "keys", "carriage", "letter"], 0.33, 0.05),
    ("lamp", ["prop.desk_lamp_arm_01"], 0.37, 0.03),
    ("computer", ["monitor", "screen", "keyboard", "mouse"], 0.39, 0.05),
    ("deskthings", [(0.72, 2.95, 0.83, 1.35, 0, 0.95)], 0.43, 0.02),
    ("cases", [(1.18, 2.1, 0.01, 0.6, 0, 0.95)], 0.44, 0.04),
    ("cabinet", [(2.4, 3.01, 0.01, 0.75, 0.75, 1.6)], 0.47, 0.03),
    ("globe", ["earth", (2.0, 2.95, 0.01, 1.35, 1.6, 2.5)], 0.49, 0.05),
    ("sideboard", [(-3.01, -2.35, 0.01, 0.72, 0.6, 2.6)], 0.54, 0.04),
    ("records", ["amp", "turntable", "disc", "arm", "label", "lp0", "lp1", "lp2", "lp3", "mushroom", (-3.01, -2.35, 0.7, 1.35, 0.6, 2.6)], 0.57, 0.05),
    ("books", ["post0", "post1", "post2", "prop.vintage_video_camera", "prop.portable_cassette_player", "prop.rubber_duck_toy", "prop.Camera_01", "prop.potted_plant_04"], 0.68, 0.06),
    ("bookcase", [(-3.01, -1.55, 0.01, 3.0, -0.01, 0.6)], 0.6, 0.1),
    ("curtain", ["curtain"], 0.54, 0.09),
    ("shelf", [(0.72, 2.95, 1.5, 2.05, 0.02, 0.4)], 0.72, 0.04),
    ("map", [(2.9, 3.01, 0.9, 2.3, 0.4, 2.0)], 0.76, 0.05),
    ("pictures", [(-3.01, -2.95, 1.3, 2.0, 0.4, 1.9)], 0.8, 0.03),
    ("lantern", ["lantern"], 0.83, 0.05),
    ("sign", ["letters"], 0.93, 0.05),
]
smooth = lambda v: v * v * (3 - 2 * v)
data = {}
for shape in ("wide", "tall"):
    for sky in ("day", "night"):
        g = json.load(open(f"{SRC}/{shape}-{sky}.json"))
        w, h = g["w"], g["h"]
        read = lambda n: np.fromfile(f"{SRC}/{n}.f32", np.float32).reshape(h, w, 4)[::-1][::2, ::2]
        pos, ids = read(f"{shape}-{sky}"), read(f"i-{shape}-{sky}")
        names = ["/"] + g["names"]
        node, mat = [n.split("/")[0] for n in names], [n.split("/")[1] for n in names]
        num = np.rint(ids[..., 1]).astype(int)
        x, y, z, d = (pos[..., i] for i in range(4))
        out = (d <= 0) | (z < -0.9)
        paint = np.isin(num, [i for i, m in enumerate(mat) if m in ("wallpaint", "floorpaint")])
        # floor and walls come all along, from the light outwards
        floor = 0.05 + 0.5 * smooth(np.clip(np.hypot(x - 0.2, (z - 2.7) * 0.8) / 4.6, 0, 1))
        wall = 0.2 + 0.68 * np.clip(np.hypot(np.hypot(x + 0.3, (y - 1.2) * 0.9), z * 0.8) / 4.6, 0, 1)
        when = np.where((y < 0.02), floor, wall)
        left = ~paint
        for name, where, start, span in THINGS:
            m = np.zeros((h // 2, w // 2), bool)
            for s in where:
                if isinstance(s, str):
                    m |= np.isin(num, [i for i, n in enumerate(node) if n == s])
                else:
                    a, b, c, e, f, k = s
                    m |= left & (x >= a) & (x <= b) & (y >= c) & (y <= e) & (z >= f) & (z <= k)
            m &= left
            if not m.any():
                continue
            left &= ~m
            v = x if name in ("sign", "shelf") else np.hypot(x - 0.2, z - 2.7) if name == "rug" else y
            lo, hi = np.percentile(v[m], [1, 99])
            when = np.where(m, start + span * np.clip((v - lo) / max(hi - lo, 1e-3), 0, 1), when)
        # what lies behind a thing waits for it, or the thing would show as a hole
        for r in (70, 34, 14):
            halo = gaussian_filter(maximum_filter(np.where(paint, 0, when), r), r / 4)
            when = np.where(paint, np.maximum(when, np.minimum(halo * (1.01 if r == 14 else 0.985), 0.97)), when)
        near = np.clip(np.rint(1 + 254 * (1 / np.maximum(d, 1e-3) - 1 / FAR) / (1 / NEAR - 1 / FAR)), 1, 255)
        near[out] = 0
        when[out] = 0
        rgb = np.stack([near, np.rint(when * 255), near * 0], 2).astype(np.uint8)
        path = f"{HERE}/../../../public/room/o-{shape}-{sky}.webp"
        Image.fromarray(rgb).save(path, lossless=True, method=6)
        print(shape, sky, rgb.shape, os.path.getsize(path) // 1000, "KB")
    p, v = g["p"], g["v"]
    data[shape] = {"w": w, "h": h, "lens": [round(p[i], 5) for i in (0, 5, 8, 9)], "view": [round(a, 5) for a in v]}
json.dump(data, open(f"{HERE}/data.json", "w"))
