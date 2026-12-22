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


S = 0.0335


def ear(h, side, n):
    """joined at the crown, folded over and hanging out to the side, tan at the tip"""
    e = h.child(n, (side * 3 * S, -0.5 * S, 6 * S))
    k = Cubes()
    put = lambda x, j, z, m: k.at.__setitem__((x if side > 0 else -1 - x, j, z), m)
    for j in (-1, 0):
        put(0, j, 0, INK)
        for z in (0, -1, -2):
            put(1, j, z, INK)
        put(2, j, -1, INK)
        put(2, j, -2, INK)
    put(1, -1, -3, RUST)
    put(2, -1, -3, RUST)
    k.build(e, S, (0, -0.5, 0))


def face(h, shut=False):
    """eight cubes wide, and nothing on it that isn't needed: blaze, cap, two tan cheeks, eyes, nose"""
    q = Cubes()
    q.fill((0, 4), (-3, 3), (0, 6), WHITE)
    q.cut((3, 4), (-3, -2), (0, 1)).cut((3, 4), (2, 3), (0, 6)).cut((3, 4), (-3, 3), (5, 6)).cut((0, 4), (2, 3), (5, 6))
    for (i, j, z) in list(q.at):
        a = i if i >= 0 else -1 - i
        if a >= 1 and z >= 4:
            q.at[(i, j, z)] = INK
        elif a >= 2 and z >= 2 and j < 1:
            q.at[(i, j, z)] = TAN
    q.fill((0, 2), (-5, -3), (0, 2), WHITE)
    q.fill((0, 1), (-6, -5), (1, 2), NOSE)
    q.build(h, S)
    for side, n in ((-1, "eyeL"), (1, "eyeR")):
        if shut:
            # one calm line, turned up at the ends
            for dx, dz in ((-0.42, 0.16), (0, 0), (0.42, 0.16)):
                h.box(side * 2 * S + dx * S, -3.04 * S, (2.75 + dz) * S, S * 0.46, S * 0.14, S * 0.24, NOSE, bevel=0)
            continue
        e = h.child(n, (side * 2 * S, -3.02 * S, 3.05 * S))
        e.box(0, 0, -S * 0.82, S * 1.2, S * 0.3, S * 1.66, NOSE, bevel=0.003)
        e.box(-S * 0.24, -S * 0.17, S * 0.2, S * 0.44, S * 0.08, S * 0.44, WHITE, bevel=0)
    for side, n in ((-1, "earL"), (1, "earR")):
        ear(h, side, "sleepear" if shut else n)


def pixel(t):
    """up on four feet, tail in the air, the way Poupie says hello"""
    b = Cubes()
    b.fill((0, 3), (-2, 5), (3, 7), WHITE).cut((2, 3), (4, 5), (3, 7)).cut((2, 3), (-2, 5), (6, 7))
    for y in ((-2, 0), (3, 5)):
        b.fill((1, 3), y, (0, 4), WHITE)
    b.fill((1, 3), (-3, -2), (0, 1), WHITE).fill((1, 3), (2, 3), (0, 1), WHITE)
    # a real neck, as wide as the chest
    b.fill((0, 2), (-3, 1), (6, 8), WHITE).fill((0, 3), (-2, 0), (6, 7), WHITE)
    b.build(t, S)
    c = t.child("collar")
    k = Cubes()
    k.fill((0, 3), (-4, 2), (8, 9), "collar").cut((2, 3), (-4, -3), (8, 9)).cut((2, 3), (1, 2), (8, 9))
    k.build(c, S)
    c.box(0, -4.12 * S, 7.0 * S, S * 1.2, S * 0.3, S * 1.2, "rosegold", bevel=0.003)
    w = t.child("tail", (0, 4.6 * S, 6.2 * S))
    k = Cubes()
    for j, z in ((0, 0), (1, 0), (1, 1), (1, 2), (1, 3)):
        k.at[(0, j, z)] = WHITE
    k.build(w, S, (0.5, 0.5, 0.5))
    face(t.child("doghead", (0, -1.2 * S, 9 * S)))


def curled(t):
    """at night: flat out on the rug, chin on two paws, the tail brought round"""
    b = Cubes()
    f = lambda x, y, z, m=WHITE: b.fill(x, y, z, m, both=False)
    # the back, higher at the haunches, with the thigh drawn on it
    f((-3, 7), (-2, 4), (0, 3)).fill((-2, 6), (-1, 3), (3, 4), WHITE, both=False)
    b.at = {c: m for c, m in b.at.items() if not (c[0] == 6 and c[1] in (-2, 3)) and not (c[0] == -3 and c[1] == 3)}
    f((3, 7), (-3, -2), (0, 3)).fill((4, 6), (-3, -2), (3, 4), WHITE, both=False)
    f((3, 4), (-3, -2), (1, 3), SHADE)
    f((2, 4), (-4, -3), (0, 1))
    # the tail, round to the front
    f((7, 8), (-2, 2), (0, 1)).fill((5, 8), (-4, -3), (0, 1), WHITE, both=False).fill((7, 8), (-3, -2), (0, 1), WHITE, both=False)
    # front paws, under the chin
    f((-6, -4), (-7, -2), (0, 1)).fill((-3, -1), (-7, -2), (0, 1), WHITE, both=False)
    b.build(t, S)
    face(t.child("sleephead", (-3.5 * S, -2.6 * S, 1.02 * S), (0, 0, 0.1)), shut=True)


def ball(t):
    """what Poupie would rather be doing"""
    k = Cubes()
    s = 0.017
    for i in range(-2, 2):
        for j in range(-2, 2):
            for z in range(0, 4):
                if sum(v in (-2, 1) for v in (i, j)) + (z in (0, 3)) < 2:
                    k.at[(i, j, z)] = "dogwhite" if (i + z) == 1 else "tennis"
    k.build(t, s)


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
