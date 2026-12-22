"""Poupie, Elliot's Jack Russell, simplified: black folded ears, a white blaze, tan cheeks, a collar with a gold tag.

Standing and facing the visitor, and curled up for the night. The head, ears and tail are their own nodes, so the page can move them.
Two looks: `pixel`, built of cubes like the terrier that lived in the site's Dock, and `toy`, a smooth vinyl figure.
"""
import math, os
import bpy, bmesh
import numpy as np
from mathutils import Matrix, Vector
from PIL import Image
from kit import CACHE, picture

INK, CREAM, WHITE, SHADE, TAN, RUST, NOSE = "dogink", "dogcream", "dogwhite", "dogshade", "dogtan", "dogrust", "dognose"


# ── cubes ──
class Cubes:
    def __init__(self):
        self.at = {}

    def fill(self, x, y, z, m, both=True):
        """ranges, end not included; x is one side only when `both`: the other side mirrors it"""
        for i in range(*x):
            for j in range(*y):
                for k in range(*z):
                    self.at[(i, j, k)] = m
                    if both:
                        self.at[(-1 - i, j, k)] = m
        return self

    def cut(self, x, y, z):
        for i in range(*x):
            for j in range(*y):
                for k in range(*z):
                    self.at.pop((i, j, k), None)
                    self.at.pop((-1 - i, j, k), None)
        return self

    def build(self, t, s, off=(0, 0, 0)):
        by = {}
        for (i, j, k), m in self.at.items():
            if all((i + a, j + b, k + c) in self.at for a, b, c in ((1, 0, 0), (-1, 0, 0), (0, 1, 0), (0, -1, 0), (0, 0, 1), (0, 0, -1))):
                continue
            by.setdefault(m, []).append((i, j, k))
        for m, cells in by.items():
            bm = bmesh.new()
            for i, j, k in cells:
                bmesh.ops.create_cube(bm, size=s * 0.985, matrix=Matrix.Translation(((i + 0.5 - off[0]) * s, (j + 0.5 - off[1]) * s, (k + 0.5 - off[2]) * s)))
            bmesh.ops.bevel(bm, geom=bm.edges[:], offset=s * 0.09, segments=1, affect="EDGES")
            # faces pressed against the next cube are never seen
            bm.normal_update()
            shut = []
            for f in bm.faces:
                n = f.normal
                if max(abs(n.x), abs(n.y), abs(n.z)) < 0.9:
                    continue
                c = f.calc_center_median() + n * (s * 0.4)
                if tuple(math.floor(c[k] / s + off[k]) for k in range(3)) in self.at:
                    shut.append(f)
            bmesh.ops.delete(bm, geom=shut, context="FACES")
            t.mesh(bm, m, smooth=30)


def ears(h, s, y=0, z=0):
    """folded over at the crown: they stick out sideways and the tips fall forward"""
    for side, n in ((-1, "earL"), (1, "earR")):
        e = h.child(n, (side * 3.2 * s, y * s, (6.4 + z) * s))
        k = Cubes()
        put = lambda x, j, z, m: k.at.__setitem__((x if side > 0 else -1 - x, j, z), m)
        for j in (-1, 0):
            for x in range(-1, 3):
                put(x, j, 1, INK)
            for x in range(0, 4):
                put(x, j, 0, INK)
        for x in range(1, 4):
            put(x, -2, 0, INK)
            put(x, -2, -1, INK if x < 3 else RUST)
        for x in range(1, 3):
            put(x, -2, -2, RUST)
        k.build(e, s)


def face(h, s, shut=False):
    q = Cubes()
    q.fill((0, 4), (-4, 3), (0, 7), WHITE)
    # rounder at every corner, narrower at the jaw
    q.cut((3, 4), (-4, -3), (0, 7)).cut((3, 4), (2, 3), (0, 7)).cut((3, 4), (-4, 3), (0, 1)).cut((3, 4), (-4, 3), (6, 7)).cut((0, 4), (2, 3), (6, 7))
    q.fill((0, 2), (-7, -4), (0, 3), WHITE).cut((1, 2), (-7, -6), (2, 3))
    for (i, j, z), m in list(q.at.items()):
        a = i if i >= 0 else -1 - i
        if j < 1 and ((a >= 1 and z >= 5) or (a >= 3 and z >= 3)):
            q.at[(i, j, z)] = INK
        elif -4 <= j < -1 and a >= 1 and z == 4 or (a == 2 and j < -1 and 2 <= z < 4):
            q.at[(i, j, z)] = TAN
    q.fill((0, 1), (-8, -7), (2, 3), NOSE)
    q.at[(0, -7, -1)] = q.at[(-1, -7, -1)] = q.at[(0, -6, -1)] = q.at[(-1, -6, -1)] = "dogtongue"
    if shut:
        for i in ((0, -7, -1), (-1, -7, -1), (0, -6, -1), (-1, -6, -1)):
            q.at.pop(i)
    q.build(h, s)
    for side, n in ((-1, "eyeL"), (1, "eyeR")):
        if shut:
            # two short strokes, closed and content
            for dx, dz in ((-0.55, 0.12), (0, -0.12), (0.55, 0.12)):
                h.box(side * 2.1 * s + dx * s, -4.06 * s, (3.1 + dz) * s, s * 0.62, s * 0.2, s * 0.34, NOSE, bevel=0)
            continue
        e = h.child(n, (side * 2.1 * s, -4.06 * s, 3.5 * s))
        e.box(0, 0, -s * 0.82, s * 1.42, s * 0.36, s * 1.64, NOSE, bevel=0.002)
        e.box(-s * 0.26, -s * 0.2, s * 0.12, s * 0.5, s * 0.1, s * 0.5, WHITE, bevel=0)
        e.box(s * 0.34, -s * 0.2, -s * 0.5, s * 0.24, s * 0.1, s * 0.24, WHITE, bevel=0)


def pixel(t):
    """up on four feet, tail in the air, the way Poupie says hello"""
    s = 0.0205
    b = Cubes()
    b.fill((0, 3), (-4, 9), (7, 13), WHITE).fill((3, 4), (-3, 8), (8, 12), WHITE).cut((2, 3), (-4, 9), (7, 8)).cut((2, 3), (8, 9), (7, 13)).cut((2, 3), (-4, 9), (12, 13))
    # chest, shoulders, haunches, four legs and their paws
    b.fill((0, 2), (-5, -4), (8, 13), WHITE)
    b.fill((1, 3), (-4, -2), (0, 8), WHITE).fill((1, 3), (-5, -4), (0, 1), WHITE)
    b.fill((1, 4), (5, 8), (6, 9), WHITE).fill((1, 3), (6, 8), (0, 7), WHITE).fill((1, 3), (5, 6), (0, 1), WHITE)
    # the neck, leaning forward into the head
    b.fill((0, 2), (-5, -1), (12, 14), WHITE).fill((0, 2), (-6, -2), (14, 17), WHITE)
    b.build(t, s)
    c = t.child("collar")
    k = Cubes()
    k.fill((0, 3), (-7, -1), (14, 15), "collar").cut((2, 3), (-7, -6), (14, 15)).cut((2, 3), (-2, -1), (14, 15)).cut((0, 2), (-6, -2), (14, 15))
    k.fill((0, 1), (-8, -7), (12, 14), "rosegold")
    k.build(c, s)
    w = t.child("tail", (0, 8.5 * s, 12 * s))
    Cubes().fill((0, 1), (0, 1), (-1, 3), WHITE).fill((0, 1), (1, 2), (2, 8), WHITE).build(w, s, (0, 0.5, 0))
    h = t.child("doghead", (0, -4 * s, 16.6 * s))
    face(h, s)
    ears(h, s, 0)


def curled(t):
    """at night: rolled up on the rug, nose by the tail"""
    s = 0.0205
    b = Cubes()
    for i in range(-9, 9):
        for j in range(-6, 7):
            for k in range(0, 7):
                x, y, z = (i + 0.5) / 8.8, (j + 0.5) / 6.4, (k - 0.6) / 6.6
                if x * x + y * y + max(z, 0) ** 2 < 1 and not (z > 0.55 and x * x + y * y < 0.09):
                    b.at[(i, j, k)] = WHITE
    # the tail comes round in front, two paws tucked under the chin
    b.fill((3, 9), (-7, -6), (0, 2), WHITE, both=False).fill((8, 10), (-6, -2), (0, 2), WHITE, both=False)
    b.fill((-7, -5), (-9, -5), (0, 2), WHITE, both=False).fill((-3, -1), (-9, -5), (0, 2), WHITE, both=False)
    b.build(t, s)
    h = t.child("sleephead", (-4 * s, -5.6 * s, 2.05 * s), (0, 0, 0.16))
    face(h, s, shut=True)
    for side in (-1, 1):
        k = Cubes()
        for j in (-1, 0):
            for x in range(-1, 3):
                k.at[(x if side > 0 else -1 - x, j, 1)] = INK
        for x in range(1, 4):
            for z, m in ((0, INK), (-1, INK), (-2, RUST)):
                if not (z == -2 and x == 3):
                    k.at[(x if side > 0 else -1 - x, -1, z)] = m
        k.build(h.child("sleepear", (side * 3.2 * s, 0, 6.4 * s)), s)


# ── vinyl ──
def coat(name, shade, size=1024):
    """paints a ball as seen all round; `shade(x, y, z)` gives a colour for each direction, in rows from the bottom"""
    v, u = np.mgrid[0:size, 0 : size * 2]
    th, ph = (v + 0.5) / size * math.pi, (u + 0.5) / (size * 2) * 2 * math.pi
    d = np.stack([np.sin(th) * np.cos(ph), np.sin(th) * np.sin(ph), -np.cos(th)], -1)
    im = Image.fromarray((np.clip(shade(d[..., 0], d[..., 1], d[..., 2])[::-1], 0, 1) * 255).astype(np.uint8)).resize((size, size // 2), Image.LANCZOS)
    p = f"{CACHE}/art/{name}.png"
    im.save(p)
    return picture(name, p, 0.32, interpolation="Linear")


def egg(t, x, y, z, r, scale, mat, nu=64, nv=40, shape=None):
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new("UVMap")
    V = []
    for j in range(nv + 1):
        a = math.pi * j / nv
        row = []
        for i in range(nu + 1):
            p = Vector((math.sin(a) * math.cos(2 * math.pi * i / nu), math.sin(a) * math.sin(2 * math.pi * i / nu), -math.cos(a)))
            k = shape(p) if shape else 1
            row.append(bm.verts.new((p.x * r * scale[0] * k, p.y * r * scale[1] * k, p.z * r * scale[2])))
        V.append(row)
    for j in range(nv):
        for i in range(nu):
            f = bm.faces.new((V[j][i], V[j][i + 1], V[j + 1][i + 1], V[j + 1][i]))
            for l, (a, b) in zip(f.loops, ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1))):
                l[uv].uv = (a / nu, b / nv)
    return t.mesh(bm, mat, (x, y, z), smooth=180, uv="own")


def toy(t):
    rgb = lambda h: np.array([int(h[i : i + 2], 16) / 255 for i in (0, 2, 4)])
    white, tan, black = rgb("fbf5ea"), rgb("dc9552"), rgb("241d20")

    def face(x, y, z):
        c = np.broadcast_to(white, x.shape + (3,)).copy()
        a = np.abs(x)
        front = y < 0.35
        blaze = 0.1 + 0.16 * np.clip(-z + 0.25, 0, 1)
        c[front & (a > blaze) & (((a - 0.42) / 0.36) ** 2 + ((z - 0.12) / 0.5) ** 2 < 1)] = tan
        c[(a > 0.1 + 0.05 * (1 - z)) & (z > 0.3 + 0.22 * np.clip(0.55 - a, -0.5, 1)) & (y < 0.5)] = black
        return c

    egg(t, 0, 0.01, 0.12, 0.12, (0.86, 0.9, 1.06), "dogvinyl", shape=lambda p: 1 - 0.24 * p.z)
    for s in (-1, 1):
        egg(t, s * 0.066, 0.02, 0.05, 0.058, (0.72, 1.12, 0.86), "dogvinyl", 32, 20)
        egg(t, s * 0.075, -0.052, 0.02, 0.026, (0.95, 1.5, 0.78), "dogvinyl", 28, 16)
        t.lathe(s * 0.036, -0.085, 0, [(0, 0), (0.021, 0.0), (0.026, 0.008), (0.024, 0.05), (0.022, 0.12), (0, 0.13)], "dogvinyl", 28, smooth=80)
        egg(t, s * 0.036, -0.098, 0.018, 0.024, (1.0, 1.3, 0.76), "dogvinyl", 28, 16)
    c = t.child("collar", (0, -0.004, 0.222), (0.12, 0, 0))
    c.lathe(0, 0, 0, [(0.05, -0.011), (0.069, -0.012), (0.074, 0), (0.069, 0.012), (0.05, 0.011)], "collar", 48, smooth=80)
    c.cyl(0, -0.082, -0.026, 0.017, 0.005, "rosegold", 32, turn=(math.pi / 2, 0, 0), bevel=0.002)
    w = t.child("tail", (0, 0.1, 0.07))
    w.tube([(0, 0, 0), (0, 0.045, 0.02), (0, 0.065, 0.06), (0, 0.062, 0.105)], 0.0145, "dogvinyl", 16)
    w.ball(0, 0.062, 0.105, 0.0145, "dogvinyl", seg=16)
    h = t.child("doghead", (0, -0.008, 0.245))
    egg(h, 0, -0.012, 0.082, 0.112, (1.08, 0.98, 0.9), coat("dogface", face), shape=lambda p: 1 - 0.05 * p.z)
    egg(h, 0, -0.112, 0.05, 0.05, (1.0, 0.95, 0.76), "dogvinyl", 40, 26)
    egg(h, 0, -0.158, 0.068, 0.017, (1.15, 0.7, 0.85), NOSE, 28, 16)
    for s, n in ((-1, "eyeL"), (1, "eyeR")):
        e = h.child(n, (s * 0.05, -0.1085, 0.1), (0.0, 0, s * 0.42))
        egg(e, 0, 0, 0, 0.0125, (0.92, 0.5, 1.2), NOSE, 24, 16)
        e.ball(-0.004, -0.0056, 0.006, 0.0032, "dogvinyl", seg=10)
    for s, n in ((-1, "earL"), (1, "earR")):
        # folded at the top, the flap flying a little outwards
        e = h.child(n, (s * 0.078, -0.012, 0.164), (-0.16, -s * 0.62, s * 0.5))
        e.slab([(-0.036, 0.012), (0.036, 0.012), (0.046, -0.03), (0.012, -0.1), (-0.012, -0.1), (-0.046, -0.03)], 0.017, INK, at=(0, -0.028, 0), bevel=0.0083)
        e.slab([(-0.024, -0.04), (0.024, -0.04), (0.008, -0.088), (-0.008, -0.088)], 0.0185, RUST, at=(0, -0.027, 0), bevel=0.006)


def dog(t):
    {"toy": toy}.get(os.environ.get("DOG"), pixel)(t)
