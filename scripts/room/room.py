"""Elliot's room. `build()` models everything; preview.py photographs it, bake.py lights and exports it."""
import math, random
import bpy, bmesh
from mathutils import Matrix, Vector
from kit import CACHE, REPO, Thing, picture, prop, rot, material
import art
from dog import ball, curled, dog

W2, D, H = 3.0, 8.4, 3.05  # half the width, the depth, the height
WIN = (-1.12, 0.42, 2.52)  # the window door: left, right, top
R = random.Random(31)


def shell():
    t = Thing("shell")
    a, b, top = WIN
    deep = 0.32
    # the window wall: long flat Toulouse bricks round the opening
    for x0, x1, z0, z1 in ((-W2, a, 0, H), (b, W2, 0, H), (a, b, top, H)):
        t.box((x0 + x1) / 2, deep / 2, z0, x1 - x0, deep, z1 - z0, "brick", bevel=0)
    # its stone frame, keystone and step
    s = 0.13
    for x in (a - s / 2 + 0.03, b + s / 2 - 0.03):
        for k in range(7):
            w = s + (0.07 if k % 2 else 0)
            t.box(x + (-1 if x < 0 else 1) * (w - s) / 2, -0.012, k * 0.36, w, 0.06, 0.352, "stone", bevel=0.006)
    t.box((a + b) / 2, -0.012, top - 0.02, b - a + 0.34, 0.06, 0.17, "stone", bevel=0.008)
    t.slab([(-0.08, 0), (0.08, 0), (0.115, 0.24), (-0.115, 0.24)], 0.09, "stone", at=((a + b) / 2, -0.06, top - 0.03), bevel=0.006)
    t.box((a + b) / 2, deep / 2, -0.03, b - a, deep + 0.1, 0.055, "stone", bevel=0.008)
    for x in (a + 0.012, b - 0.012):
        t.box(x, deep / 2, 0, 0.024, deep, top, "stone", bevel=0)
    t.box((a + b) / 2, deep / 2, top - 0.024, b - a, deep, 0.024, "stone", bevel=0)
    # the other walls, the floor, the ceiling and its beams
    for x in (-W2 - 0.05, W2 + 0.05):
        t.box(x, -D / 2, 0, 0.1, D, H, "plaster", bevel=0)
    t.box(0, -D - 0.05, 0, 2 * W2 + 0.2, 0.1, H, "plaster", bevel=0)
    t.box(0, -D / 2, -0.1, 2 * W2, D, 0.1, "parquet", bevel=0)
    t.box(0, -D / 2, H, 2 * W2, D, 0.1, "ceiling", bevel=0)
    for i in range(7):
        t.box(-2.7 + i * 0.9, -D / 2, H - 0.17, 0.13, D, 0.17, "beam", bevel=0.008)
    t.box(0, -0.06, H - 0.2, 2 * W2, 0.12, 0.2, "beam", bevel=0.008)
    # skirting
    for x in (-W2 + 0.012, W2 - 0.012):
        t.box(x, -D / 2, 0, 0.024, D, 0.14, "white", bevel=0.006)
    for x0, x1 in ((-W2, a - 0.17), (b + 0.17, W2)):
        t.box((x0 + x1) / 2, -0.012, 0, x1 - x0, 0.024, 0.14, "white", bevel=0.006)


def window():
    a, b, top = WIN
    t = Thing("window")
    y = 0.17
    for x in (a + 0.045, b - 0.045):
        t.box(x, y, 0, 0.045, 0.07, top - 0.02, "white")
    t.box((a + b) / 2, y, top - 0.075, b - a - 0.05, 0.07, 0.055, "white")
    # two leaves, opened into the room
    w = (b - a) / 2 - 0.06
    for side, x, turn in ((-1, a + 0.07, -1.62), (1, b - 0.07, 1.62)):
        leaf = t.child(f"leaf{'L' if side < 0 else 'R'}", (x, y - 0.02, 0.03), (0, 0, turn))
        s = -side
        h = top - 0.13
        cx = s * w / 2
        for px in (0.03, w - 0.03):
            leaf.box(s * px, 0, 0, 0.06, 0.042, h, "white")
        for pz, ph in ((0, 0.34), (0.86, 0.04), (1.42, 0.04), (1.96, 0.04), (h - 0.07, 0.07)):
            leaf.box(cx, 0, pz, w - 0.1, 0.036, ph, "white")
        leaf.box(cx, 0, 0.07, w - 0.2, 0.05, 0.2, "white", bevel=0.012)
        g = leaf.box(cx, 0, 0.34, w - 0.1, 0.005, h - 0.4, "glass", bevel=0)
        g.name = g.data.name = f"glass{side}"
        if side < 0:
            leaf.rod((s * (w - 0.03), -0.03, 0.3), (s * (w - 0.03), -0.03, h - 0.1), 0.007, "brass")
            leaf.ball(s * (w - 0.03), -0.045, 1.02, 0.022, "brass", (1, 1, 1.35))
    # shutters folded back on the street, in the city's woad blue
    for s, x in ((-1, a), (1, b)):
        sh = t.child(f"shutter{s}", (x + s * -0.005, 0.34, 0.05), (0, 0, s * 0.22))
        for px in (0.03, w - 0.05):
            sh.box(s * px, 0, 0, 0.06, 0.035, top - 0.12, "shutter")
        for k in range(38):
            sh.box(s * (w / 2 - 0.01), 0, 0.08 + k * 0.061, w - 0.12, 0.012, 0.052, "shutter", bevel=0.002, turn=(0.5, 0, 0))
    # the balcony: a stone lip, an iron rail with scrolls, geraniums
    r = t.child("rail", (0, 0.62, 0))
    r.box((a + b) / 2, -0.12, -0.12, b - a + 0.7, 0.5, 0.11, "stone")
    for z in (0.09, 0.98):
        r.box((a + b) / 2, 0.02, z, b - a + 0.5, 0.022, 0.018, "iron", bevel=0.003)
    r.box((a + b) / 2, 0.02, 1.0, b - a + 0.54, 0.05, 0.022, "iron", bevel=0.008)
    n = 7
    step = (b - a + 0.4) / n
    for i in range(n + 1):
        r.rod((a - 0.2 + i * step, 0.02, 0.09), (a - 0.2 + i * step, 0.02, 1.0), 0.007, "iron", 6)
    for i in range(n):
        cx = a - 0.2 + (i + 0.5) * step
        for flip in (1, -1):
            pts = []
            for k in range(26):
                th = k / 25 * math.pi * 3.1
                rad = 0.085 * (1 - k / 31)
                pts.append((cx + flip * (rad * math.cos(th) - 0.0) * 0.86, 0.02, 0.54 + flip * (0.2 - rad * math.sin(th) * 1.0) + flip * 0.06))
            r.tube(pts, 0.0055, "iron", 6, smooth_path=False)
        r.ball(cx, 0.02, 0.545, 0.016, "brass")
    box = r.child("geraniums", ((a + b) / 2 - 0.02, -0.1, 0.0))
    box.box(0, 0, 0, 0.95, 0.17, 0.15, "terracotta", bevel=0.012)
    box.box(0, 0, 0.14, 0.9, 0.13, 0.014, "soil", bevel=0)
    foliage(box, 60, lambda: (R.uniform(-0.43, 0.43), R.uniform(-0.07, 0.07), 0.15), 0.17, 0.05, flowers=17)
    # curtains, drawn to the sides
    c = Thing("curtain")
    c.rod((a - 0.42, -0.12, 2.78), (b + 0.42, -0.12, 2.78), 0.013, "brass", 12)
    for x in (a - 0.44, b + 0.44):
        c.ball(x, -0.12, 2.78, 0.032, "brass")
    for x in (a - 0.33, b + 0.33):
        c.rod((x, 0, 2.78), (x, -0.12, 2.78), 0.008, "brass")
    for side, x in ((-1, a - 0.2), (1, b + 0.2)):
        bm = bmesh.new()
        nx, nz = 90, 30
        V = []
        for j in range(nz + 1):
            v = j / nz
            row = []
            for i in range(nx + 1):
                u = i / nx - 0.5
                # gathered at the rod, tied at a third of the height, loose below
                tie = math.exp(-(((v - 0.36) / 0.13) ** 2))
                spread = 0.5 * (1 - 0.6 * tie) * (1 + 0.14 * (1 - v))
                fold = math.sin(u * 2 * math.pi * 7 + math.sin(v * 3) * 0.5) * (0.035 * (1 - 0.45 * tie))
                fold += math.sin(u * 2 * math.pi * 2.3 + v * 4) * 0.012 * (1 - v)
                row.append(bm.verts.new((x + u * spread - side * 0.05 * tie + side * 0.02, -0.12 + fold, 0.025 + v * 2.76)))
            V.append(row)
        for j in range(nz):
            for i in range(nx):
                bm.faces.new((V[j][i], V[j][i + 1], V[j + 1][i + 1], V[j + 1][i]))
        o = c.mesh(bm, "linen", smooth=80)
        if sum(p.normal.y for p in o.data.polygons) > 0:
            o.data.flip_normals()
        c.tube([(x - side * 0.05 + 0.13 * math.cos(q), -0.12 + 0.062 * math.sin(q), 1.0 - 0.02 * math.cos(q)) for q in (k / 12 * 2 * math.pi for k in range(12))], 0.01, "mustard", 8, closed=True)


def foliage(t, n, at, high, size, flowers=0, mat="leaf"):
    bm = bmesh.new()
    fl = bmesh.new()
    for i in range(n + flowers):
        x, y, z = at()
        h = R.uniform(0.25, 1) * high * (1.12 if i >= n else 1)
        q = Matrix.Translation((x + R.uniform(-0.3, 0.3) * h, y + R.uniform(-0.5, 0.3) * h, z + h)) @ rot((R.uniform(-0.9, 0.9), R.uniform(-0.9, 0.9), R.uniform(0, 6)))
        if i >= n:
            for k in range(7):
                o = Vector((R.uniform(-1, 1), R.uniform(-1, 1), R.uniform(-0.6, 0.6))) * size * 0.55
                bmesh.ops.create_icosphere(fl, subdivisions=1, radius=size * 0.3, matrix=Matrix.Translation(o) @ q)
            continue
        # a rounded leaf, creased along its middle
        ring = [q @ Vector((math.cos(k) * size * 0.75, math.sin(k) * size, abs(math.cos(k)) * size * 0.28)) for k in (j / 9 * 2 * math.pi for j in range(9))]
        c = bm.verts.new(q @ Vector((0, 0, 0)))
        v = [bm.verts.new(p) for p in ring]
        for j in range(9):
            bm.faces.new((c, v[j], v[(j + 1) % 9]))
    t.mesh(bm, mat, smooth=180)
    if flowers:
        t.mesh(fl, "petal", smooth=80)
    else:
        fl.free()


SPINES = ["red", "navy", "mustard", "sage", "cream", "coral", "blue", "terracotta", "leather", "paper", "green", "reddark"]


# round the posts, only cloth that keeps its voice down
QUIET = ["clothbrown", "navy", "clothgreen", "clothwine", "clothbrown", "clothgrey", "navy", "clothgreen"]


def books(t, x0, x1, y, z, h, lean=True, seed=0, spines=SPINES):
    r = random.Random(seed)
    x = x0
    while x < x1 - 0.02:
        w = r.uniform(0.016, 0.045)
        if x + w > x1:
            break
        bh = h * r.uniform(0.68, 0.97)
        d = r.uniform(0.15, 0.2)
        m = r.choice(spines)
        tilt = r.uniform(-0.09, 0.09) if lean and r.random() < 0.08 else 0
        o = t.box(x + w / 2, y + d / 2, z, w - 0.0015, d, bh, m, bevel=0.0035, turn=(0, tilt, 0))
        # no two spines faded alike
        k, tint = r.uniform(0.55, 1.2), [r.uniform(0.82, 1.18) for _ in range(3)]
        at = o.data.color_attributes.new("paint", "FLOAT_COLOR", "POINT")
        at.data.foreach_set("color", [k * tint[0], k * tint[1], k * tint[2], 1.0] * len(o.data.vertices))
        t.box(x + w / 2, y + d / 2 + 0.003, z + 0.004, w - 0.007, d - 0.002, bh - 0.002, "page", bevel=0)
        band = "brass" if m in ("navy", "green", "leather", "reddark") or m.startswith("cloth") else "cream" if m != "cream" and m != "paper" else "navy"
        if r.random() < 0.7:
            for k in (0.12, 0.8) if r.random() < 0.6 else (0.72,):
                t.box(x + w / 2, y - 0.0004, z + bh * k, w - 0.006, 0.002, 0.004 if r.random() < 0.6 else bh * 0.1, band, bevel=0)
        x += w + r.uniform(0, 0.0015)


def stack(t, x, y, z, n, seed, w=0.19, d=0.14, spines=SPINES):
    r = random.Random(seed)
    for _ in range(n):
        h = r.uniform(0.018, 0.036)
        a = r.uniform(-0.22, 0.22)
        m = r.choice(spines)
        t.box(x, y, z, w, d, h, m, bevel=0.003, turn=(0, 0, a))
        t.box(x, y - 0.002, z + 0.003, w - 0.008, d, h - 0.006, "page", bevel=0, turn=(0, 0, a))
        z += h + 0.001
    return z


def library():
    """Blog: the painted bookcase left of the window"""
    x0, x1, d, top = -2.94, -1.6, 0.33, 2.72
    t = Thing("library")
    w = x1 - x0
    cx = (x0 + x1) / 2
    y = -d / 2
    t.box(cx, -0.012, 0.1, w, 0.02, top - 0.1, "greenin", bevel=0)
    for x in (x0 + 0.02, x1 - 0.02):
        t.box(x, y, 0.1, 0.04, d, top - 0.1, "green")
    # one bay runs the whole width: the posts have it to themselves
    for z0, z1 in ((0.1, 1.46), (1.9, top)):
        t.box(cx, y, z0, 0.04, d, z1 - z0, "green")
    t.box(cx, y, 0, w - 0.03, d - 0.05, 0.1, "green")
    for k, (e, hh) in enumerate(((0.05, 0.05), (0.09, 0.035), (0.03, 0.05))):
        t.box(cx, y - e / 2, top + sum((0.05, 0.035, 0.05)[:k]), w + e, d + e, hh, "green", bevel=0.01)
    levels = [0.1, 0.74, 1.08, 1.46, 1.9, 2.26]
    for z in levels:
        t.box(cx, y, z, w - 0.04, d - (0 if z == 0.74 else 0.015), 0.028, "green")
    # doors below
    half = w / 2 - 0.05
    for s in (-1, 1):
        dx = cx + s * (half / 2 + 0.022)
        t.box(dx, -d - 0.008, 0.14, half, 0.022, 0.585, "green", bevel=0.005)
        t.box(dx, -d - 0.018, 0.2, half - 0.12, 0.012, 0.465, "green", bevel=0.008)
        t.ball(cx + s * 0.06, -d - 0.035, 0.46, 0.014, "brass")
    # a brass lamp over the cornice
    t.tube([(cx, -d - 0.02, top + 0.1), (cx, -d - 0.11, top + 0.2), (cx, -d - 0.23, top + 0.14)], 0.006, "brass", 8)
    t.cyl(cx - 0.2, -d - 0.24, top + 0.12, 0.022, 0.4, "brass", turn=(0, math.pi / 2, 0))
    L, C, Q = x0 + 0.05, cx, x1 - 0.05
    q = {"spines": QUIET}
    books(t, L, C - 0.03, -d + 0.03, 0.768, 0.28, seed=3, **q)
    books(t, C + 0.03, Q - 0.2, -d + 0.03, 0.768, 0.28, seed=4, **q)
    books(t, L, L + 0.27, -d + 0.03, 1.108, 0.31, seed=9, **q)
    books(t, Q - 0.25, Q, -d + 0.03, 1.108, 0.31, seed=11, **q)
    books(t, C - 0.3, C - 0.03, -d + 0.03, 1.928, 0.29, seed=12, **q)
    books(t, C + 0.03, C + 0.2, -d + 0.03, 1.928, 0.29, seed=16, **q)
    books(t, L, L + 0.32, -d + 0.03, 2.288, 0.3, seed=18, **q)
    books(t, Q - 0.24, Q, -d + 0.03, 2.288, 0.3, seed=20, **q)
    # the light over them: a brass strip behind the lip of the shelf above
    t.cyl(L + 0.03, -d + 0.045, 1.892, 0.008, Q - L - 0.06, "brass", turn=(0, math.pi / 2, 0))
    # three books face out at eye height: the page prints the latest posts on them
    covers = [("#1f5058", ["A week in", "Ireland"], "7-0"), ("#24334b", ["Ricing a", "laptop"], "0-1"), ("#6b2f45", ["Pixel", "fonts"], "3-0")]
    for i, (cloth, title, scene) in enumerate(covers):
        bx = cx + (i - 1) * 0.325
        b = t.child(f"post{i}", (bx, -d + 0.09, 1.49), (-0.14, 0, 0))
        b.root.scale = (1.16,) * 3
        b.box(0, 0.014, 0, 0.205, 0.028, 0.287, ("sage", "navy", "reddark")[i], bevel=0.004)
        b.box(0.003, 0.014, 0.004, 0.203, 0.022, 0.279, "page", bevel=0)
        b.sheet(0, -0.0008, 0.1435, 0.2, 0.28, picture(f"cover{i}", art.book(i, cloth, title, scene), 0.5))
    # and what gathers between them
    v = t.child("things", (0, 0, 0))
    prop("vintage_video_camera", (C + 0.16, -d + 0.13, 1.108), 0.5, 1.35, t.root, ratio=0.3)
    stack(v, Q - 0.1, -d + 0.13, 0.768, 5, 5, w=0.17, spines=QUIET)
    stack(v, C - 0.15, -d + 0.14, 1.108, 3, 8, spines=QUIET)
    prop("portable_cassette_player", (C - 0.15, -d + 0.13, 1.2), 0.2, 1.1, t.root, ratio=0.35)
    # someone has to be told about the bug
    prop("rubber_duck_toy", (L + 0.14, -d + 0.15, 1.928), 0.35, 0.5, t.root, ratio=0.5)
    new = art.duck(f"{CACHE}/rubber_duck_toy/textures")
    for im in bpy.data.images:
        for old, path in (("rubber_duck_toy_diff", new[0]), ("rubber_duck_toy_arm", new[1])):
            if old in im.filepath or old in im.name:
                im.filepath = path
                im.reload()
    fr = v.child("frame", (C + 0.42, -d + 0.12, 1.93), (-0.12, 0, -0.15))
    fr.box(0, 0, 0, 0.17, 0.016, 0.22, "brass", bevel=0.004)
    fr.sheet(0, -0.0095, 0.11, 0.14, 0.19, picture("fuji", f"{REPO}/public/studio/scene-8-0.png", 0.4))
    prop("Camera_01", (C + 0.16, -d + 0.13, 2.288), 0.25, 1.0, t.root, ratio=0.35)
    prop("potted_plant_04", (C - 0.12, -d + 0.15, 2.288), 0.4, 0.55, t.root, ratio=0.6)


def neon():
    """the name in bent glass: one tube per stroke, following the site's own pixel letters"""
    letters, n, tall = art.strokes("Elliot Moreau")
    px = 1.84 / n
    t = Thing("neon", (1.95, -0.07, 2.1))
    x0 = -n * px / 2
    at = lambda c, y=0.0: (x0 + (c[0] + 0.5) * px, y, (tall - c[1] - 0.5) * px)
    r = px * 0.25
    for k, path in enumerate(letters):
        ring = path[0] == path[-1] and len(path) > 3
        if len(path) == 1:
            t.ball(*at(path[0]), r * 1.25, "neon", seg=12)
            continue
        pts = [at(c) for c in (path[:-1] if ring else path)]
        # corners bent over a flame, never square
        soft = []
        m = len(pts)
        for i, p in enumerate(pts):
            if not ring and i in (0, m - 1):
                soft.append(p)
                continue
            q, w = pts[i - 1], pts[(i + 1) % m]
            straight = all(abs((p[j] - q[j]) - (w[j] - p[j])) < 1e-6 for j in (0, 2))
            if straight:
                continue
            for f, g in ((0.45, 0), (0.18, 0.05), (0.05, 0.18), (0, 0.45)):
                soft.append(tuple(p[j] * (1 - f - g) + q[j] * f + w[j] * g for j in range(3)))
        t.tube(soft, r, "neon", 10, closed=ring, smooth_path=False)
        if not ring:
            for p in (pts[0], pts[-1]):
                t.ball(*p, r, "neon", seg=10)
                # blacked-out electrodes going back to the wall
                t.cyl(p[0], 0.0, p[2], r * 0.92, 0.06, "black", 8, turn=(-math.pi / 2, 0, 0), bevel=0)
        # little glass stand-offs hold each stroke
        for i in range(m // 4, m, max(4, m // 2)):
            p = pts[i]
            t.cyl(p[0], 0.004, p[2], 0.0035, 0.064, "glasspost", 8, turn=(-math.pi / 2, 0, 0), bevel=0)
            t.cyl(p[0], 0.058, p[2], 0.009, 0.01, "steel", 10, turn=(-math.pi / 2, 0, 0), bevel=0)
    # its transformer on the wall and the cord down to the desk
    end = -x0 - 0.02
    t.box(end + 0.0, 0.035, -0.17, 0.13, 0.05, 0.055, "black", bevel=0.008)
    t.box(end + 0.0, 0.008, -0.155, 0.05, 0.004, 0.018, "cream", bevel=0.001)
    t.tube([(end - 0.05, 0.02, 0.05), (end - 0.055, 0.045, -0.02), (end - 0.04, 0.045, -0.12)], 0.0035, "black", 6)
    t.tube([(end + 0.066, 0.045, -0.15), (end + 0.085, 0.05, -0.3), (end + 0.08, 0.055, -0.8), (end + 0.082, 0.055, -1.32)], 0.0035, "black", 6)


def keyboard(t, x, y, z, turn=0.0):
    k = t.child("keyboard", (x, y, z), (0.06, 0, turn))
    k.box(0, 0, 0, 0.32, 0.125, 0.02, "cream", bevel=0.007)
    k.box(0, 0, 0.0185, 0.302, 0.107, 0.003, "creamdark", bevel=0)
    rows = [15, 14.5, 13.5, 12.5, 8]
    for j in range(5):
        y0 = 0.042 - j * 0.0205
        x0 = -0.148
        widths = {0: [1] * 13 + [2], 1: [1.5] + [1] * 12 + [1.5], 2: [1.8] + [1] * 11 + [2.2], 3: [2.3] + [1] * 10 + [2.7], 4: [1.3, 1.3, 1.3, 6.2, 1.2, 1.2, 1.2, 1.3]}[j]
        unit = 0.296 / sum(widths)
        for i, u in enumerate(widths):
            m = "coral" if (j, i) in ((0, 0), (2, 12)) else "sage" if i in (0, len(widths) - 1) and j else "white"
            k.box(x0 + u * unit / 2, y0, 0.02, u * unit - 0.0022, 0.0182, 0.0095 + 0.0012 * abs(2 - j), m, bevel=0.0028)
            x0 += u * unit
    del rows


def computer(t):
    """Projects: a cream CRT on the machine it came with"""
    c = t.child("computer", (2.1, -0.42, 0.78), (0, 0, -0.1))
    c.box(0, 0, 0, 0.44, 0.4, 0.095, "cream", bevel=0.012)
    c.box(0, -0.2, 0.012, 0.4, 0.012, 0.07, "creamdark", bevel=0.004)
    c.box(0.09, -0.207, 0.043, 0.15, 0.006, 0.012, "black", bevel=0.001)
    c.box(0.145, -0.21, 0.028, 0.02, 0.006, 0.01, "coral", bevel=0.002)
    c.box(-0.15, -0.209, 0.035, 0.035, 0.008, 0.022, "cream", bevel=0.003)
    for i in range(9):
        c.box(-0.085 + i * 0.012, -0.206, 0.024, 0.005, 0.006, 0.045, "black", bevel=0.001)
    m = c.child("monitor", (0, 0.0, 0.1), (-0.05, 0, 0))
    m.cyl(0, 0.02, 0, 0.11, 0.02, "creamdark", bevel=0.005)
    m.box(0, -0.1, 0.02, 0.45, 0.17, 0.37, "cream", bevel=0.02, seg=4)
    m.slab([(-0.19, 0.045), (0.19, 0.045), (0.165, 0.35), (-0.165, 0.35)], 0.2, "cream", at=(0, -0.03, 0), bevel=0.02)
    for i in range(12):
        m.box(0, 0.03 + i * 0.011, 0.349, 0.24, 0.005, 0.006, "creamdark", bevel=0.001)
    # a deep bezel, then the glass
    m.box(0, -0.186, 0.075, 0.385, 0.012, 0.296, "creamdark", bevel=0.012, seg=3)
    m.box(0, -0.191, 0.088, 0.355, 0.01, 0.27, "black", bevel=0.012, seg=3)
    s = m.sheet(0, -0.1965, 0.223, 0.335, 0.25, picture("screen", art.screen(), 0.12, glow=1.6), bulge=0.012, n=12)
    s.name = s.data.name = "screen"
    m.box(-0.17, -0.188, 0.041, 0.05, 0.004, 0.016, "brass", bevel=0.001)
    for i in range(3):
        m.cyl(0.11 + i * 0.03, -0.184, 0.049, 0.0085, 0.01, "creamdark", turn=(math.pi / 2, 0, 0), seg=16)
    m.cyl(0.065, -0.185, 0.049, 0.003, 0.004, "coral", turn=(math.pi / 2, 0, 0), seg=10)
    # mat, keyboard, mouse
    t.box(2.08, -0.64, 0.78, 0.66, 0.24, 0.004, "navy", bevel=0.0015)
    keyboard(t, 2.03, -0.645, 0.784, -0.02)
    ms = t.child("mouse", (2.32, -0.64, 0.784), (0, 0, 0.15))
    ms.ball(0, 0, 0.008, 0.03, "cream", (0.95, 1.6, 0.8))
    ms.box(0, -0.028, 0.03, 0.004, 0.014, 0.005, "coral", bevel=0.001)
    t.tube([(2.312, -0.59, 0.79), (2.32, -0.5, 0.787), (2.38, -0.36, 0.787), (2.36, -0.2, 0.787)], 0.0022, "creamdark", 6)


def typewriter(t):
    """Mail: a red portable. Its keys go down, and the letter is written on the sheet that's in it."""
    st = t.child("slope", (1.14, -0.4, 0.78), (0, 0, 0.1))
    st.slab([(-0.25, 0), (0.25, 0), (0.25, 0.115), (-0.25, 0.012)], 0.5, "oak", turn=(0, 0, math.pi / 2), bevel=0.004).location = (0.25, 0, 0)
    w = st.child("typewriter", (0, 0.0, 0.074), (0.203, 0, 0))
    w.root.scale = (1.34,) * 3
    w.slab([(-0.2, 0), (0.2, 0), (0.2, 0.112), (-0.05, 0.112), (-0.072, 0.052), (-0.2, 0.034)], 0.33, "red", at=(0, 0, 0), turn=(0, 0, math.pi / 2), bevel=0.012).location = (0.165, 0.0, 0)
    w.slab([(-0.2, 0.0), (0.2, 0.0), (0.2, 0.03), (-0.2, 0.03)], 0.35, "reddark", turn=(0, 0, math.pi / 2), bevel=0.006).location = (0.175, 0.0, -0.002)
    # keys on four stepped rows, laid out the French way, their tops turned up to whoever types
    k = w.child("keys", (0, 0, 0))
    caps = bmesh.new()
    cuv = caps.loops.layers.uv.new("UVMap")
    tip = 0.42
    for j in range(4):
        for i in range(11 - (j == 3)):
            kx = (i - 5) * 0.0262 + (j % 2) * 0.012
            ky = -0.166 + j * 0.0292
            kz = 0.05 + j * 0.0155
            k.cyl(kx, ky + 0.004, kz - 0.012, 0.0032, 0.026, "steel", seg=8, bevel=0)
            cap = k.child("cap", (kx, ky, kz + 0.016), (tip, 0, 0))
            cap.lathe(0, 0, 0, [(0.0085, 0), (0.0121, 0.004), (0.0108, 0.0072), (0.0100, 0.0062)], "black", 18)
            ring = []
            for n in range(20):
                u, v = math.cos(n * math.pi / 10) * 0.0101, math.sin(n * math.pi / 10) * 0.0101
                ring.append(caps.verts.new((kx + u, ky + v * math.cos(tip) - 0.0067 * math.sin(tip), kz + 0.016 + v * math.sin(tip) + 0.0067 * math.cos(tip))))
            f = caps.faces.new(ring)
            for n, l in enumerate(f.loops):
                l[cuv].uv = ((i + 0.5 + math.cos(n * math.pi / 10) * 0.49) / 11, (j + 0.5 + math.sin(n * math.pi / 10) * 0.49) / 4)
    k.mesh(caps, picture("keys", art.keys(), 0.3), smooth=None, uv="own", closed=False)
    k.box(0, -0.1935, 0.043, 0.15, 0.015, 0.009, "black", bevel=0.004, turn=(0.25, 0, 0))
    # type basket and ribbon spools
    w.lathe(0, -0.002, 0.105, [(0, 0), (0.07, 0), (0.075, 0.012), (0.0, 0.004)], "black", 28)
    for i in range(19):
        a = math.pi * (0.12 + 0.76 * i / 18)
        w.rod((math.cos(a) * 0.068, -0.002 - math.sin(a) * 0.045, 0.119), (math.cos(a) * 0.018, 0.026, 0.128), 0.0016, "steel", 5)
    for s in (-1, 1):
        w.cyl(s * 0.118, 0.016, 0.11, 0.03, 0.014, "black")
        w.cyl(s * 0.118, 0.016, 0.124, 0.014, 0.006, "mustard")
        # the ribbon runs from each spool to the middle
        w.rod((s * 0.09, 0.03, 0.121), (s * 0.02, 0.058, 0.142), 0.003, "black", 6)
    # the carriage
    c = w.child("carriage", (0.0, 0.088, 0.135))
    c.box(0, 0.005, -0.028, 0.37, 0.05, 0.022, "steel", bevel=0.004)
    c.cyl(-0.185, 0, 0.018, 0.0225, 0.37, "rubber", turn=(0, math.pi / 2, 0))
    for s in (-1, 1):
        c.cyl(s * 0.2 - 0.012, 0, 0.018, 0.02, 0.026, "black", turn=(0, math.pi / 2, 0), seg=18)
    c.rod((-0.18, -0.028, 0.026), (0.18, -0.028, 0.026), 0.0026, "steel", 8)
    v = c.child("lever", (-0.19, -0.02, 0.03))
    v.tube([(0, 0, 0), (-0.035, -0.03, 0.02), (-0.05, -0.08, 0.015)], 0.004, "steel", 8)
    v.ball(-0.051, -0.084, 0.0145, 0.0068, "black")
    # the fork that holds the ribbon where the next letter falls
    g = w.child("guide", (0.0, 0.056, 0.139))
    for s in (-1, 1):
        g.box(s * 0.0095, 0, 0, 0.004, 0.0022, 0.0235, "steel", bevel=0.0006)
    g.box(0, -0.0004, 0, 0.022, 0.003, 0.006, "steel", bevel=0.0006)
    g.box(0, 0.0006, 0.0095, 0.03, 0.0007, 0.0055, "black", bevel=0)
    g.box(0, 0.0006, 0.0155, 0.03, 0.0007, 0.0045, "red", bevel=0)
    # the sheet comes up round the roller and leans back. The page bends and
    # lengthens it along the same path (room.ts), so keep the numbers alike.
    bm = bmesh.new()
    luv = bm.loops.layers.uv.new("UVMap")
    R, tilt, long, across, turns, up = 0.0236, 0.2, 0.27, 0.33, 8, 16
    path = [(-R * math.cos(a), 0.018 + R * math.sin(a)) for a in [-0.9 + n * (tilt + 0.9) / turns for n in range(turns + 1)]]
    y0, z0 = path[-1]
    path += [(y0 + math.sin(tilt) * long * n / up, z0 + math.cos(tilt) * long * n / up) for n in range(1, up + 1)]
    far = [0.0]
    for (a0, b0), (a1, b1) in zip(path, path[1:]):
        far.append(far[-1] + math.hypot(a1 - a0, b1 - b0))
    cols = 8
    rows = [[bm.verts.new(((n / cols - 0.5) * across, y, z)) for n in range(cols + 1)] for y, z in path]
    for r in range(len(rows) - 1):
        for n in range(cols):
            f = bm.faces.new((rows[r][n], rows[r][n + 1], rows[r + 1][n + 1], rows[r + 1][n]))
            for l, (u, q) in zip(f.loops, ((n, r), (n + 1, r), (n + 1, r + 1), (n, r + 1))):
                l[luv].uv = (u / cols, far[q] / far[-1])
    p = c.mesh(bm, picture("letter", art.letter(), 0.95), smooth=80, uv="own")
    p.name = p.data.name = "letter"


def desk():
    t = Thing("desk")
    t.box(1.78, -0.42, 0.74, 2.3, 0.72, 0.04, "oak", bevel=0.006)
    # drawers on the right, steel legs on the left
    t.box(2.62, -0.4, 0.06, 0.46, 0.6, 0.67, "white", bevel=0.005)
    for k in range(3):
        t.box(2.62, -0.706, 0.09 + k * 0.215, 0.43, 0.018, 0.2, "white", bevel=0.005)
        t.tube([(2.56, -0.716, 0.2 + k * 0.215), (2.565, -0.735, 0.2 + k * 0.215), (2.675, -0.735, 0.2 + k * 0.215), (2.68, -0.716, 0.2 + k * 0.215)], 0.005, "brass", 8, smooth_path=False)
    for x in (2.44, 2.8):
        for y in (-0.15, -0.64):
            t.cyl(x, y, 0, 0.014, 0.065, "brass")
    for y in (-0.12, -0.72):
        t.tube([(0.7, y, 0.735), (0.74, y, 0.0), (0.82, y, 0.0), (0.9, y, 0.735)], 0.008, "iron", 10, smooth_path=False)
    t.box(0.8, -0.42, 0.0, 0.05, 0.62, 0.012, "iron", bevel=0.003)
    computer(t)
    typewriter(t)
    prop("desk_lamp_arm_01", (1.62, -0.2, 0.78), -0.5, 0.82, t.root, ratio=0.5)
    # the small things that make a desk somebody's
    s = t.child("clutter")
    s.lathe(2.52, -0.62, 0.78, [(0.0, 0), (0.034, 0), (0.038, 0.006), (0.04, 0.088), (0.036, 0.088), (0.033, 0.012), (0, 0.01)], "blue", 28)
    s.cyl(2.52, -0.62, 0.855, 0.036, 0.002, "soil", bevel=0)
    s.tube([(2.558, -0.62, 0.86), (2.59, -0.62, 0.855), (2.592, -0.62, 0.815), (2.557, -0.62, 0.8)], 0.0055, "blue", 8)
    s.box(2.68, -0.6, 0.78, 0.15, 0.21, 0.016, "leather", turn=(0, 0, -0.25))
    s.box(2.68, -0.6, 0.7835, 0.144, 0.204, 0.0115, "page", bevel=0, turn=(0, 0, -0.25))
    s.rod((2.62, -0.67, 0.801), (2.7, -0.55, 0.801), 0.004, "brass", 8)
    z = stack(s, 2.72, -0.26, 0.78, 6, 21, 0.21, 0.16)
    # headphones, hung over the books
    hp = s.child("headphones", (2.72, -0.26, z), (0, 0, 0.35))
    hp.tube([(0.082 * math.cos(q), 0, 0.05 + 0.095 * math.sin(q)) for q in (math.pi * (0.0 + k / 14) for k in range(15))], 0.0075, "black", 10)
    for q in (-1, 1):
        hp.cyl(q * 0.088 - 0.014, 0, 0.04, 0.036, 0.028, "cream", turn=(0, math.pi / 2, 0))
        hp.cyl(q * 0.07 - 0.01, 0, 0.04, 0.034, 0.02, "leather", turn=(0, math.pi / 2, 0), bevel=0.007)
    # letters and stamps by the typewriter, pencils
    for k in range(4):
        e = s.child(f"env{k}", (0.83 + k * 0.006, -0.69 + k * 0.004, 0.7805 + k * 0.003), (0, 0, 0.35 - k * 0.12))
        e.box(0, 0, 0, 0.2, 0.125, 0.0022, "paper", bevel=0.0008)
        for i in range(9):
            for yy in (-0.059, 0.059):
                e.box(-0.09 + i * 0.0225, yy, 0.0018, 0.0105, 0.006, 0.0007, ("red", "blue")[i % 2], bevel=0)
    s.box(0.87, -0.59, 0.7925, 0.024, 0.03, 0.0008, "coral", bevel=0, turn=(0, 0, -0.01))
    s.lathe(0.79, -0.2, 0.78, [(0, 0), (0.036, 0), (0.04, 0.012), (0.036, 0.1), (0.032, 0.1), (0.034, 0.012), (0, 0.01)], "mustard", 24)
    for k in range(7):
        a = k * 0.9
        s.rod((0.79 + 0.012 * math.cos(a), -0.2 + 0.012 * math.sin(a), 0.795), (0.79 + 0.045 * math.cos(a), -0.2 + 0.035 * math.sin(a), 0.93 + (k % 3) * 0.015), 0.0036, SPINES[k], 7)
    # the picture ledge under the neon
    t.box(1.82, -0.075, 1.6, 2.0, 0.13, 0.024, "oak", bevel=0.004)
    t.box(1.82, -0.136, 1.62, 2.0, 0.01, 0.016, "oak", bevel=0.003)
    g = t.child("ledge", (0, 0, 1.624))
    for x, w, h, sc, m, a in ((1.02, 0.3, 0.2, "7-0", "oak", -0.1), (1.27, 0.2, 0.26, "5-0", "black", -0.13), (2.6, 0.34, 0.23, "3-2", "white", -0.1)):
        f = g.child(f"print{sc}", (x, -0.085 if w < 0.25 else -0.06, 0.0), (a, 0, 0))
        f.box(0, 0, 0, w, 0.014, h, m, bevel=0.003)
        f.box(0, -0.004, 0.012, w - 0.024, 0.012, h - 0.024, "paper", bevel=0)
        f.sheet(0, -0.0106, h / 2, w - 0.06, (w - 0.06) * 0.5417 if w > h else h - 0.07, picture(f"scene{sc}", f"{REPO}/public/studio/scene-{sc}.png", 0.5))
    g.lathe(1.5, -0.07, 0, [(0, 0), (0.035, 0), (0.05, 0.03), (0.046, 0.07), (0.024, 0.1), (0.03, 0.12)], "blue", 28)
    for k in range(5):
        a = k * 1.25
        g.tube([(1.5, -0.07, 0.1), (1.5 + 0.03 * math.cos(a), -0.07 + 0.015 * math.sin(a), 0.2), (1.5 + 0.075 * math.cos(a), -0.07 + 0.03 * math.sin(a), 0.27 + 0.02 * (k % 3))], 0.0018, "sage", 5)
        g.ball(1.5 + 0.075 * math.cos(a), -0.07 + 0.03 * math.sin(a), 0.275 + 0.02 * (k % 3), 0.014, "mustard", (1, 1, 1.25), 12)
    # a small robot, a rubik's cube, a cactus
    b = g.child("robot", (1.76, -0.075, 0), (0, 0, 0.2))
    b.box(0, 0, 0.03, 0.06, 0.045, 0.06, "sage", bevel=0.006)
    b.box(0, 0, 0.094, 0.05, 0.04, 0.04, "cream", bevel=0.006)
    for q in (-1, 1):
        b.cyl(q * 0.011, -0.019, 0.116, 0.0065, 0.004, "coral", turn=(math.pi / 2, 0, 0), seg=14)
        b.box(q * 0.017, 0, 0, 0.018, 0.03, 0.032, "navy")
        b.tube([(q * 0.031, 0, 0.078), (q * 0.046, 0, 0.06), (q * 0.044, -0.012, 0.035)], 0.006, "navy", 8)
    b.rod((0, 0, 0.13), (0, 0, 0.155), 0.0016, "steel", 6)
    b.ball(0, 0, 0.158, 0.005, "red", seg=10)
    q3 = g.child("cube", (2.0, -0.075, 0), (0, 0, 0.6))
    q3.box(0, 0, 0, 0.056, 0.056, 0.056, "black", bevel=0.003)
    cc = ["red", "blue", "mustard", "white", "sage", "coral"]
    for i in range(3):
        for j in range(3):
            q3.box((i - 1) * 0.018, -0.028, 0.0025 + j * 0.018, 0.0155, 0.0012, 0.0155, cc[(i * 5 + j * 3) % 6], bevel=0)
            q3.box(-0.028, (i - 1) * 0.018, 0.0025 + j * 0.018, 0.0012, 0.0155, 0.0155, cc[(i * 2 + j * 5 + 1) % 6], bevel=0)
            q3.box((i - 1) * 0.018, (j - 1) * 0.018, 0.0555, 0.0155, 0.0155, 0.0012, cc[(i + j * 2 + 3) % 6], bevel=0)
    g.lathe(2.26, -0.075, 0, [(0, 0), (0.03, 0), (0.042, 0.06), (0.037, 0.06), (0.034, 0.05), (0, 0.05)], "terracotta", 24)
    for px, pz, r, sz in ((0, 0.085, 0.024, 1.7), (0.03, 0.1, 0.011, 1.5), (-0.028, 0.085, 0.01, 1.4)):
        g.ball(2.26 + px, -0.075, pz, r, "leaf", (1, 1, sz), 14)


def records():
    """Now: the walnut cabinet on the left wall, the turntable on it"""
    t = Thing("records", (-2.72, -1.5, 0), math.pi / 2)  # its front faces the room (+x)
    w, d, h = 1.74, 0.46, 0.64
    t.box(0, 0, 0.16, w, d, 0.024, "walnut")
    t.box(0, 0, h - 0.024, w, d, 0.026, "walnut")
    t.box(0, d / 2 - 0.008, 0.17, w - 0.02, 0.012, h - 0.18, "walnut")
    for x in (-w / 2 + 0.012, -0.3, 0.3, w / 2 - 0.012):
        t.box(x, 0, 0.17, 0.024, d - 0.004, h - 0.18, "walnut")
    for x in (-w / 2 + 0.12, w / 2 - 0.12):
        for y in (-0.16, 0.16):
            t.lathe(x, y, 0, [(0.011, 0), (0.012, 0.02), (0.02, 0.16)], "walnut", 16)
            t.cyl(x, y, 0, 0.0125, 0.022, "brass", 16)
    # records in the middle and right, a slatted door on the left
    r = random.Random(5)
    for x0, x1 in ((-0.285, 0.285), (0.315, w / 2 - 0.03)):
        x = x0
        while x < x1 - 0.004:
            m = r.choice(SPINES + ["black", "white"])
            t.box(x + 0.0024, -0.01 + r.uniform(-0.01, 0.006), 0.185, 0.0042, 0.315, 0.315, m, bevel=0, turn=(0, r.uniform(-0.012, 0.012), 0))
            x += 0.0052
    for i in range(18):
        t.box(-w / 2 + 0.045 + i * 0.0295, -d / 2 + 0.014, 0.188, 0.022, 0.016, h - 0.22, "oak", bevel=0.005)
    # the turntable
    # the receiver under it: the page lights its display and its keys
    a = t.child("amp", (-0.26, 0, h + 0.002))
    for x in (-0.27, 0.27):
        for y in (-0.14, 0.14):
            a.cyl(x, y, 0, 0.018, 0.014, "rubber")
    a.box(0, 0.004, 0.014, 0.66, 0.38, 0.136, "walnut", bevel=0.005)
    a.box(0, -0.188, 0.022, 0.634, 0.012, 0.118, "champagne", bevel=0.003)
    a.box(-0.115, -0.1935, 0.032, 0.384, 0.006, 0.098, "black", bevel=0.002)
    k = t.child("turntable", (-0.26, 0, h + 0.152))
    k.root.scale = (1.12,) * 3
    k.box(0, 0, 0.012, 0.46, 0.37, 0.07, "walnut", bevel=0.008)
    k.box(0, 0, 0.081, 0.45, 0.36, 0.005, "black", bevel=0.002)
    for x in (-0.19, 0.19):
        for y in (-0.14, 0.14):
            k.cyl(x, y, 0, 0.02, 0.013, "rubber")
    p = k.child("disc", (-0.055, 0, 0.088))
    p.lathe(0, 0, 0, [(0.15, 0), (0.156, 0.004), (0.156, 0.014), (0.15, 0.017), (0, 0.017)], "steel", 64)
    p.lathe(0, 0, 0.0175, [(0.1525, 0), (0.1525, 0.002), (0.147, 0.003)] + [(0.145 - i * 0.0062, 0.003 - (0.0009 if i % 2 else 0)) for i in range(15)] + [(0.052, 0.003), (0, 0.003)], "vinyl", 72, smooth=8)
    lb = p.round(0, 0, 0.0211, 0.05, picture("label", art.label(), 0.5))
    lb.name = lb.data.name = "label"
    p.cyl(0, 0, 0.02, 0.0035, 0.012, "steel", 10)
    a = k.child("arm", (0.165, 0.115, 0.086), (0, 0, 0.36))
    a.cyl(0, 0, 0, 0.03, 0.014, "steel")
    a.cyl(0, 0, 0.012, 0.014, 0.034, "steel")
    a.tube([(0, 0.055, 0.044), (0, 0, 0.044), (0.004, -0.09, 0.043), (-0.006, -0.17, 0.04), (-0.022, -0.21, 0.036)], 0.0042, "steel", 10)
    a.cyl(0, 0.045, 0.044, 0.016, 0.03, "black", turn=(-math.pi / 2, 0, 0))
    a.box(-0.027, -0.222, 0.026, 0.016, 0.034, 0.011, "black", turn=(0, 0, -0.45))
    k.cyl(0.19, -0.13, 0.086, 0.016, 0.012, "steel")
    k.box(0.19, -0.075, 0.086, 0.012, 0.045, 0.004, "steel")
    k.box(0.19, -0.075, 0.09, 0.01, 0.01, 0.006, "coral", bevel=0.002)
    # speakers
    for s, sx in ((-1, 0.24), (1, 0.73)):
        q = t.child(f"speaker{s}", (sx, 0.085, h + 0.002), (0, 0, -s * 0.12 - 0.3))
        q.box(0, 0, 0, 0.2, 0.24, 0.32, "walnut", bevel=0.006)
        q.box(0, -0.119, 0.008, 0.184, 0.008, 0.304, "black", bevel=0.003)
        q.lathe(0, -0.123, 0.115, [(0.078, 0), (0.08, 0.006), (0.07, 0.008), (0.062, 0.002), (0.03, -0.018), (0.026, -0.008), (0, -0.002)], "rubber", 36, turn=(math.pi / 2, 0, 0))
        q.lathe(0, -0.123, 0.115, [(0.079, 0.004), (0.083, 0.006), (0.083, 0.001)], "brass", 36, turn=(math.pi / 2, 0, 0))
        q.lathe(0, -0.123, 0.247, [(0.036, 0), (0.038, 0.005), (0.026, 0.004), (0.012, 0.006), (0, 0.01)], "cream", 28, turn=(math.pi / 2, 0, 0))
    # the last records played, leaning on the speakers, the newest in front; a mushroom lamp over them
    for i in range(4):
        c = t.child(f"lp{i}", (0.265 + i * 0.13, -0.165 + i * 0.018, h + 0.002))
        c.root.rotation_euler = (-0.17, 0, 0.13)
        # the record itself looks out of the top
        c.lathe(0.006, 0.0005, 0.186, [(0, 0.0008), (0.15, 0.0008), (0.151, 0), (0.15, -0.0008), (0, -0.0008)], "vinyl", 72, turn=(math.pi / 2, 0, 0))
        for x, z, lw, lh in ((0, 0, 0.312, 0.003), (0, 0.309, 0.312, 0.003), (-0.1545, 0, 0.003, 0.312), (0.1545, 0, 0.003, 0.312)):
            c.box(x, 0, z, lw, 0.009, lh, "paper", bevel=0)
        c.sheet(0, 0.0042, 0.156, 0.31, 0.31, "paper", turn=(0, 0, math.pi), n=6)
        c.sheet(0, -0.0046, 0.156, 0.311, 0.311, picture(f"lp{i}", art.sleeve(i), 0.42), n=6)
    l = t.child("mushroom", (0.73, 0.085, h + 0.322))
    l.root.scale = (1.05,) * 3
    l.lathe(0, 0, 0, [(0.07, 0), (0.078, 0.01), (0.05, 0.05), (0.026, 0.12), (0.022, 0.2), (0.03, 0.215)], "coral", 36)
    l.lathe(0, 0, 0.2, [(0.03, 0.0), (0.12, -0.012), (0.126, -0.008)] + [(0.128 * math.cos(k * math.pi / 32), 0.112 * math.sin(k * math.pi / 32)) for k in range(17)], "lampglow", 112)
    # three prints over it
    for i, (sc, m) in enumerate((("7-1", "black"), ("8-1", "oak"))):
        f = t.child(f"poster{i}", (0.02 + i * 0.6, d / 2 + 0.03, 1.5))
        f.box(0, 0, 0, 0.5, 0.02, 0.36, m, bevel=0.004)
        # mat and print are one sheet, so no light is lost in the step between them
        f.sheet(0, -0.0112, 0.18, 0.476, 0.336, picture(f"framed{sc}", art.framed(sc), 0.6), n=10)


def globe():
    """Atlas: a floor globe in a turned cradle"""
    t = Thing("globe", (2.47, -2.0, 0), 0.3)
    r = 0.29
    c = 0.79
    for k in range(4):
        a = k * math.pi / 2 + math.pi / 4
        x, y = math.cos(a) * 0.31, math.sin(a) * 0.31
        t.lathe(x, y, 0, [(0.012, 0), (0.016, 0.03), (0.024, 0.05), (0.014, 0.08), (0.02, 0.2), (0.026, 0.34), (0.014, 0.38), (0.024, 0.41), (0.018, 0.6), (0.022, 0.76)], "walnut", 18)
    for z, th in ((0.17, 0.022),):
        t.box(0, 0, z, 0.6, 0.03, th, "walnut", turn=(0, 0, math.pi / 4))
        t.box(0, 0, z, 0.6, 0.03, th, "walnut", turn=(0, 0, -math.pi / 4))
    t.lathe(0, 0, 0.17, [(0.05, 0), (0.055, 0.03), (0.02, 0.05), (0.014, 0.2), (0.022, 0.3)], "walnut", 20)
    # the horizon ring
    t.lathe(0, 0, c - 0.015, [(0.325, 0), (0.4, 0), (0.405, 0.008), (0.4, 0.022), (0.325, 0.022), (0.32, 0.01), (0.325, 0)], "walnut", 64)
    t.lathe(0, 0, c + 0.0075, [(0.335, 0), (0.392, 0), (0.392, 0.0012), (0.335, 0.0012), (0.335, 0)], "paper", 64)
    for k in range(48):
        a = k * math.pi / 24
        t.box(math.cos(a) * 0.38, math.sin(a) * 0.38, c + 0.0085, 0.018 if k % 4 else 0.034, 0.003, 0.0006, "black", bevel=0, turn=(0, 0, a))
    # meridian and ball
    m = t.child("meridian", (0, 0, c), (0, 0.41, 0.0))
    m.lathe(0, 0, 0, [(0.303, -0.007), (0.318, -0.007), (0.318, 0.007), (0.303, 0.007), (0.303, -0.007)], "brass", 72, turn=(math.pi / 2, 0, 0))
    for s in (-1, 1):
        m.cyl(0, 0, s * 0.31 - 0.012, 0.012, 0.024, "brass")
    b = m.child("earth", (0, 0, 0), (0, 0, 1.75))
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new("UVMap")
    nu, nv = 72, 36
    V = [[bm.verts.new((r * math.sin(math.pi * j / nv) * math.cos(2 * math.pi * i / nu), r * math.sin(math.pi * j / nv) * math.sin(2 * math.pi * i / nu), -r * math.cos(math.pi * j / nv))) for i in range(nu + 1)] for j in range(nv + 1)]
    for j in range(nv):
        for i in range(nu):
            f = bm.faces.new((V[j][i], V[j][i + 1], V[j + 1][i + 1], V[j + 1][i]))
            for l, (a, e) in zip(f.loops, ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1))):
                l[uv].uv = (a / nu, e / nv)
    o = b.mesh(bm, picture("earthmap", art.globe(), 0.35), smooth=180, uv="own")
    o.name = o.data.name = "earth"
    # two suitcases beside it
    s = Thing("cases", (1.42, -0.36, 0), 1.45)
    for z, w, d, h, m, a in ((0, 0.62, 0.42, 0.19, "leather", 0), (0.195, 0.52, 0.36, 0.16, "sage", 0.1)):
        q = s.child(f"case{m}", (0, 0, z), (0, 0, a - math.pi / 2))
        q.box(0, 0, 0.004, w, d, h, m, bevel=0.022, seg=4)
        for pw, pd in ((w - 0.045, d + 0.003), (w + 0.003, d - 0.045)):
            q.box(0, 0, 0.004 + h * 0.62, pw, pd, 0.006, "brass", bevel=0.001)
        for x in (-w * 0.3, w * 0.3):
            q.box(x, 0, 0.001, 0.03, d + 0.008, h + 0.006, "walnut" if m == "sage" else "black", bevel=0.004)
            q.box(x, -d / 2 - 0.006, h * 0.5, 0.036, 0.006, 0.03, "brass", bevel=0.002)
        q.tube([(-0.06, -d / 2 - 0.004, h * 0.5), (-0.055, -d / 2 - 0.035, h * 0.5), (0.055, -d / 2 - 0.035, h * 0.5), (0.06, -d / 2 - 0.004, h * 0.5)], 0.008, "black", 8, smooth_path=False)


def travels():
    """Atlas, on the right wall: the relief map, a pin for every trip, a thread between them"""
    t = Thing("map", (W2 - 0.005, -1.24, 1.2), -math.pi / 2)
    w, h = 1.4, 0.88
    t.box(0, -0.014, 0, w + 0.08, 0.028, h + 0.08, "oak", bevel=0.006)
    t.sheet(0, -0.0285, h / 2 + 0.04, w, h, picture("relief", art.globe(), 0.75))
    pts = [(-0.02, 0.8), (-0.05, 0.83), (-0.47, 0.76), (-0.36, 0.75), (0.32, 0.62)]
    for i, (u, v) in enumerate(pts):
        x, z = u * w, v * h + 0.04
        t.rod((x, -0.028, z), (x, -0.052, z + 0.004), 0.0014, "steel", 6)
        t.ball(x, -0.055, z + 0.004, 0.0085, ("red", "mustard", "cream", "coral", "blue")[i], seg=14)
        if i:
            a = pts[0]
            q = (a[0] * w, -0.05, a[1] * h + 0.044)
            t.tube([q, ((q[0] + x) / 2, -0.05, max(q[2], z) - 0.03), (x, -0.05, z + 0.004)], 0.0016, "red", 5)
    t.tube([(0, -0.02, h + 0.14), (0, -0.1, h + 0.21), (0, -0.2, h + 0.17)], 0.006, "brass", 8)
    t.cyl(-0.19, -0.21, h + 0.155, 0.02, 0.38, "brass", turn=(0, math.pi / 2, 0))
    # a coat rail by the way out, with the bag that's always packed
    k = Thing("hooks", (W2, -3.75, 1.72), -math.pi / 2)
    k.box(0, -0.012, 0, 0.62, 0.024, 0.09, "oak", bevel=0.005)
    for x in (-0.22, 0, 0.22):
        k.tube([(x, -0.02, 0.05), (x, -0.075, 0.035), (x, -0.085, 0.07)], 0.007, "brass", 8)


def middle():
    """the rug, a chair to sink into, a stool, the dog"""
    t = Thing("rug", (0.2, -2.75, 0), 0.03)
    w, d = 2.55, 1.76
    t.box(0, 0, 0.0, w, d, 0.011, "cream", bevel=0.004)
    s = t.sheet(0, 0, 0.0116, w, d, picture("rug", art.rug(), 0.98), turn=(-math.pi / 2, 0, 0))
    s.name = s.data.name = "rug"
    bm = bmesh.new()
    r = random.Random(2)
    for sx in (-1, 1):
        for i in range(110):
            y = -d / 2 + 0.01 + i * (d - 0.02) / 109
            q = Matrix.Translation((sx * (w / 2 + 0.026), y, 0.004)) @ rot((0, 0, r.uniform(-0.25, 0.25)))
            bmesh.ops.create_cube(bm, size=1, matrix=q @ Matrix.Diagonal((0.056, 0.0055, 0.004, 1)))
    t.mesh(bm, "cream", smooth=None)
    # the dog in the patch of sun, on the rug
    dog(Thing("dog", (0.1, -2.5, 0.012), -0.62, 1.0))
    curled(Thing("dogsleep", (0.78, -2.62, 0.012), -0.12, 1.12))
    ball(Thing("ball", (-0.4, -2.3, 0.012), 0.5))
    c = Thing("lounge", (-1.42, -1.55, 0), 0)
    prop("mid_century_lounge_chair", (0, 0, 0), 0.75, 1.0, c.root)
    prop("throw_pillows_01", (0.05, -0.02, 0.44), 0.55, 0.72, c.root, keep=lambda o: o.name.endswith("a") or "01_a" in o.name or o.name.endswith("_01"))
    st = Thing("stool", (-0.86, -1.95, 0), 0.2)
    st.cyl(0, 0, 0.43, 0.19, 0.028, "oak", 48, bevel=0.008)
    for k in range(3):
        a = k * 2 * math.pi / 3 + 0.4
        st.rod((math.cos(a) * 0.1, math.sin(a) * 0.1, 0.44), (math.cos(a) * 0.19, math.sin(a) * 0.19, 0.0), 0.012, "oak", 12)
    st.lathe(0.05, 0.05, 0.458, [(0, 0), (0.045, 0), (0.068, 0.009), (0.066, 0.011), (0, 0.004)], "white", 36)
    st.lathe(0.05, 0.05, 0.463, [(0, 0), (0.022, 0), (0.036, 0.045), (0.033, 0.045), (0.02, 0.005), (0, 0.004)], "white", 32)
    st.cyl(0.05, 0.05, 0.495, 0.031, 0.002, "soil", 24, bevel=0)
    prop("croissant", (-0.08, -0.05, 0.458), 0.6, 0.9, st.root)
    # green by the window
    p = Thing("plant", (0.72, -0.98, 0), 0)
    p.cyl(0, 0, 0.0, 0.0, 0.001, "oak", 8)
    prop("potted_plant_02", (-1.98 - 0.72 + 0.0, 0, 0), 0, 1, p.root, ratio=0.4)


def lights():
    """a paper lantern over the room"""
    t = Thing("lantern", (0.62, -2.3, 2.5))
    r = 0.21
    n = 22
    prof = []
    for k in range(n * 2 + 1):
        a = -math.pi / 2 * 0.93 + k / (n * 2) * math.pi * 0.93
        rr = r * math.cos(a) * (1.0 if k % 2 else 0.968)
        prof.append((max(rr, 0.03), r * 0.9 * math.sin(a)))
    t.lathe(0, 0, 0, prof, "lantern", 56, smooth=20)
    t.rod((0, 0, r * 0.88), (0, 0, H - 2.5), 0.004, "black", 8)
    t.cyl(0, 0, H - 2.5 - 0.03, 0.04, 0.03, "brass")


def tags():
    """a luggage tag on a red string on the five things that open: a drawing, and the app's name"""
    for n, at, k in (("blog", (-2.27, -0.352, 1.462), 1.6), ("work", (2.36, -0.66, 1.24), 1.75), ("contact", (1.47, -0.56, 1.13), 1.7), ("now", (-2.6, -2.385, 0.65), 1.45), ("atlas", (2.3, -2.425, 0.79), 1.4)):
        t = Thing(f"tag{n}", at, 0.0, k)
        t.tube([(-0.004, 0, 0), (-0.007, -0.004, -0.03), (0, -0.005, -0.056), (0.007, -0.004, -0.03), (0.004, 0, 0)], 0.0016, "red", 6)
        t.slab([(-0.034, -0.04), (0.034, -0.04), (0.054, -0.062), (0.054, -0.196), (-0.054, -0.196), (-0.054, -0.062)], 0.0022, "tagpaper", at=(0, -0.006, 0), bevel=0.0006)
        t.lathe(0, -0.0068, -0.056, [(0.0045, 0), (0.0095, 0), (0.0095, 0.0012), (0.0045, 0.0012)], "coral", 20, turn=(math.pi / 2, 0, 0))
        t.sheet(0, -0.0085, -0.1295, 0.104, 0.13, picture(f"sign{n}", art.sign(n), 0.9))


def view(sky="day"):
    """what's outside: the painted river, bright, a good way off"""
    t = Thing("view", (-0.2, 7.0, 1.0))
    s = t.sheet(0, 0, 0.75, 12.8, 8.0, picture("view", f"{REPO}/public/studio/{sky}.png", 1.0, glow=1.0))
    s.name = s.data.name = "view"
    s.visible_diffuse = False
    s.visible_shadow = False


def build(sky="day"):
    shell()
    window()
    library()
    desk()
    neon()
    records()
    globe()
    travels()
    middle()
    lights()
    tags()
    view(sky)
