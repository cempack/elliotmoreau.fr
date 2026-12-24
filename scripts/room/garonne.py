"""
python garonne.py [width] [samples]: the view from the window, the Garonne at the Pont Neuf with the dome of La Grave.

It is built in relief and photographed once, but not with its light: the page puts that on, for the real hour,
from the same sun as the room (src/components/room/river.ts). Three pictures hold what it needs:
  g-paint   the colours of things
  g-light   red: the open sky on them; green, blue: the sun from the left, and from the right
  g-place   red: lamps and lit windows; green: 1 for things, 0 for the sky; blue: how much air is before them;
            under the horizon only the river shows any sky, so there green is 1 for what stands on land and up to
            three quarters for the water; everything in that is what it mirrors.
"""
import math, os, random, sys
import bpy
import numpy as np
from mathutils import Matrix, Vector
from PIL import Image

W = int(sys.argv[1]) if len(sys.argv) > 1 else 1920
SPP = int(sys.argv[2]) if len(sys.argv) > 2 else 48
H = W * 5 // 8
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.environ.get("OUT", os.path.join(HERE, "../../public/room"))
TMP = os.environ.get("TMP_DIR", "/tmp/garonne")
os.makedirs(TMP, exist_ok=True)
rnd = random.Random(7)

# the eye over the water, how wide it sees (as a tangent), and where straight ahead lies on the picture
EYE, WIDE, AHEAD, HORIZON = 9.0, 1.634, 0.6, 0.44

bpy.ops.wm.read_factory_settings(use_empty=True)
S = bpy.context.scene
C = S.collection.objects


def srgb(h):
    c = [int(h[i : i + 2], 16) / 255 for i in (1, 3, 5)]
    return [((v + 0.055) / 1.055) ** 2.4 if v > 0.04045 else v / 12.92 for v in c]


def paint(name, colour, vary=0.12, size=0.5, glow=0.0, streak=1.0):
    """a colour that is never quite the same twice"""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes["Principled BSDF"]
    b.inputs["Roughness"].default_value = 1
    b.inputs["Specular IOR Level"].default_value = 0
    at = nt.nodes.new("ShaderNodeNewGeometry")
    mul = nt.nodes.new("ShaderNodeVectorMath")
    mul.operation = "MULTIPLY"
    mul.inputs[1].default_value = (size, size, size * streak)
    n = nt.nodes.new("ShaderNodeTexNoise")
    n.inputs["Scale"].default_value = 1
    n.inputs["Detail"].default_value = 5
    n.inputs["Roughness"].default_value = 0.7
    r = nt.nodes.new("ShaderNodeMapRange")
    r.inputs["From Min"].default_value, r.inputs["From Max"].default_value = 0.3, 0.7
    r.inputs["To Min"].default_value, r.inputs["To Max"].default_value = 1 - vary * 1.6, 1 + vary
    v = nt.nodes.new("ShaderNodeVectorMath")
    v.operation = "SCALE"
    v.inputs[0].default_value = srgb(colour)
    nt.links.new(at.outputs["Position"], mul.inputs[0])
    nt.links.new(mul.outputs[0], n.inputs["Vector"])
    nt.links.new(n.outputs[0], r.inputs["Value"])
    nt.links.new(r.outputs[0], v.inputs["Scale"])
    nt.links.new(v.outputs[0], b.inputs["Base Color"])
    if glow:
        b.inputs["Emission Color"].default_value = (1, 1, 1, 1)
        b.inputs["Emission Strength"].default_value = glow
    return m


MAT = {
    "brick": paint("brick", "#c4694a", 0.2, 0.9, streak=3),
    "brick2": paint("brick2", "#d08360", 0.16, 0.7, streak=3),
    "brick3": paint("brick3", "#b85f48", 0.18, 0.8, streak=3),
    "wash": paint("wash", "#e3b48f", 0.1, 0.4),
    "stone": paint("stone", "#e2cfae", 0.14, 1.1),
    "stone2": paint("stone2", "#cdb893", 0.16, 1.3),
    "wet": paint("wet", "#7d6650", 0.25, 0.8),
    "tile": paint("tile", "#b8694c", 0.25, 1.4),
    "copper": paint("copper", "#7fae9c", 0.12, 0.35, streak=0.25),
    "copper2": paint("copper2", "#648f80", 0.12, 0.35),
    "leaf": paint("leaf", "#5f7f35", 0.35, 0.5),
    "leaf2": paint("leaf2", "#7b9140", 0.35, 0.5),
    "bark": paint("bark", "#6d5a48", 0.2, 2),
    "shut": paint("shut", "#8fa3a0", 0.1, 1),
    "pane": paint("pane", "#3b4550", 0.1, 1),
    "lit": paint("lit", "#5a4a38", 0.1, 1, glow=1.0),
    "grass": paint("grass", "#7c8a45", 0.3, 0.4),
    "road": paint("road", "#b3a48f", 0.1, 0.5),
    "far": paint("far", "#c08a70", 0.25, 0.09),
    "hill": paint("hill", "#7d8a62", 0.2, 0.02),
}
bag = {}


def put(mat, V, F, at=None):
    """faces go in one heap per colour"""
    v, f = bag.setdefault(mat, ([], []))
    n = len(v)
    v.extend([tuple(at @ Vector(p)) if at else tuple(p) for p in V])
    f.extend([[i + n for i in q] for q in F])


CUBE = [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]


def box(mat, x0, y0, z0, x1, y1, z1, at=None):
    put(mat, [(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0), (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)], CUBE, at)


def lathe(mat, x, y, prof, n=48, at=None, ribs=0, a0=0.0):
    V = [(x + r * math.cos(a0 + 2 * math.pi * k / n), y + r * math.sin(a0 + 2 * math.pi * k / n), z) for r, z in prof for k in range(n)]
    F = [(i * n + k, i * n + (k + 1) % n, (i + 1) * n + (k + 1) % n, (i + 1) * n + k) for i in range(len(prof) - 1) for k in range(n)]
    put(mat, V, F, at)


def place(x, y, turn=0.0, z=0.0):
    return Matrix.Translation((x, y, z)) @ Matrix.Rotation(math.radians(turn), 4, "Z")


# ── the bridge: seven arches of brick, stone at every edge, and an eye through each pier ──
def bridge(at):
    spans = [13, 16.5, 20, 22.5, 20.5, 17, 13.5]
    pier = 5.4
    thick = 11.0
    total = sum(spans) + pier * 8
    x = -total / 2
    deck = lambda q: 12.6 + 1.6 * (1 - (2 * q / total) ** 2)
    step = 0.3
    arches, piers = [], []
    for i, s in enumerate(spans):
        piers.append(x + pier / 2)
        x += pier
        arches.append((x + s / 2, s / 2, min(8.6, s * 0.4) + 1.4))
        x += s
    piers.append(x + pier / 2)

    def under(q):
        for c, r, h in arches:
            if abs(q - c) < r:
                # flatter than a circle, like a basket's handle
                return 0.6 + h * (1 - (abs(q - c) / r) ** 2.3) ** (1 / 2.1)
        return -1.0

    def eye(q):
        for c in piers[1:-1]:
            if abs(q - c) < 1.5:
                e = 2.0 * math.sqrt(1 - ((q - c) / 1.5) ** 2)
                return 8.3 - e, 8.3 + e
        return None

    n = int(total / step)
    for k in range(n):
        a, b = -total / 2 + k * total / n, -total / 2 + (k + 1) * total / n
        m = (a + b) / 2
        # both ends of a strip from the same side of any edge
        lo = [under(min(max(q, m - 0.49 * step), m + 0.49 * step)) for q in (a, b)]
        hi = [deck(a), deck(b)]
        hole = eye(m)
        rows = [(lo, [hole[0]] * 2), ([hole[1]] * 2, hi)] if hole else [(lo, hi)]
        for bot, top in rows:
            for y, turn in ((0, False), (thick, True)):
                q = [(a, y, bot[0]), (b, y, bot[1]), (b, y, top[1]), (a, y, top[0])]
                put("brick2", q, [(3, 2, 1, 0) if turn else (0, 1, 2, 3)], at)
        put("brick3", [(a, 0, lo[0]), (b, 0, lo[1]), (b, thick, lo[1]), (a, thick, lo[0])], [(3, 2, 1, 0)], at)
        if hole:
            put("stone2", [(a, 0, hole[0]), (b, 0, hole[0]), (b, thick, hole[0]), (a, thick, hole[0])], [(0, 1, 2, 3)], at)
            put("stone2", [(a, 0, hole[1]), (b, 0, hole[1]), (b, thick, hole[1]), (a, thick, hole[1])], [(3, 2, 1, 0)], at)
        for y0, y1, z0, z1, mat in ((-0.45, 0.4, -0.05, 0.42, "stone"), (-0.15, 0.25, 0.42, 1.35, "brick2"), (-0.28, 0.36, 1.35, 1.6, "stone"), (thick - 0.3, thick, 0, 1.5, "brick2")):
            put(mat, [(a, y0, hi[0] + z0), (b, y0, hi[1] + z0), (b, y1, hi[1] + z0), (a, y1, hi[0] + z0), (a, y0, hi[0] + z1), (b, y0, hi[1] + z1), (b, y1, hi[1] + z1), (a, y1, hi[0] + z1)], CUBE, at)
        put("road", [(a, 0, hi[0]), (b, 0, hi[1]), (b, thick, hi[1]), (a, thick, hi[0])], [(0, 1, 2, 3)], at)
    # the arches' stones
    for c, r, h in arches:
        T = [math.pi * k / 34 for k in range(35)]
        pt = lambda t, off: (c - (r + off) * math.copysign(abs(math.cos(t)) ** (2 / 2.1), math.cos(t)), 0.6 + (h + off) * abs(math.sin(t)) ** (2 / 2.3))
        for k in range(34):
            deep = 1.25 if k % 2 else 0.95
            (x0, z0), (x1, z1), (x2, z2), (x3, z3) = pt(T[k] + 0.006, -0.02), pt(T[k + 1] - 0.006, -0.02), pt(T[k + 1] - 0.006, deep), pt(T[k] + 0.006, deep)
            put("stone" if k % 2 else "stone2", [(x0, 0.5, z0), (x1, 0.5, z1), (x2, 0.5, z2), (x3, 0.5, z3), (x0, -0.2, z0), (x1, -0.2, z1), (x2, -0.2, z2), (x3, -0.2, z3)], CUBE, at)
    for c in piers[1:-1]:
        # the ring round each eye
        for k in range(20):
            t0, t1 = 2 * math.pi * k / 20 + 0.012, 2 * math.pi * (k + 1) / 20 - 0.012
            q = [(c + f * math.cos(t), 8.3 + g * math.sin(t)) for f, g, t in ((1.45, 1.95, t0), (1.45, 1.95, t1), (2.1, 2.62, t1), (2.1, 2.62, t0))]
            put("stone" if k % 2 else "stone2", [(x, 0.3, z) for x, z in q] + [(x, -0.18, z) for x, z in q], CUBE, at)
        # a bow against the current
        w = pier / 2 + 0.25
        ring = [(-w, 0.2), (-w, -0.9), (-w * 0.55, -3.1), (0, -4.1), (w * 0.55, -3.1), (w, -0.9), (w, 0.2)]
        m = len(ring)
        for mat, z0, z1, s in (("wet", -1, 0.75, 1.1), ("stone2", 0.75, 1.9, 1.06), ("brick", 1.9, 4.7, 1), ("stone", 4.7, 5.1, 1.07)):
            put(mat, [(c + x * s, y * s, z0) for x, y in ring] + [(c + x * s, y * s, z1) for x, y in ring], [(i, i + 1, i + 1 + m, i + m) for i in range(m - 1)] + [tuple(range(m, 2 * m))], at)
        put("stone2", [(c + x * 1.03, y * 1.03, 5.1) for x, y in ring] + [(c, 0.1, 6.6)], [(i, i + 1, m) for i in range(m - 1)], at)
        lamp(at @ Vector((c, 0.1, deck(c) + 1.6)))
    return total


lamps = []


def lamp(p, tall=3.0):
    x, y, z = p
    lathe("pane", x, y, [(0.09, z), (0.05, z + tall)], 8)
    lathe("lit", x, y, [(0.02, z + tall), (0.24, z + tall + 0.12), (0.26, z + tall + 0.5), (0.02, z + tall + 0.72)], 10)
    lamps.append((x, y, z + tall + 0.3))


# ── houses, seen along their front: `at` puts the front's foot at y = 0, facing −y ──
def house(at, wide, floors, wall="brick2", tall=3.6, deep=11.0, bay=2.7, shutters=True, arcade=False, light=0.3, roof=2.2):
    h = floors * tall + 0.9
    box(wall, 0, 0, -1, wide, deep, h, at)
    box("stone", -0.12, -0.35, h - 0.25, wide + 0.12, 0.2, h + 0.1, at)
    put("tile", [(-0.3, -0.6, h + 0.1), (wide + 0.3, -0.6, h + 0.1), (wide + 0.3, deep / 2, h + roof), (-0.3, deep / 2, h + roof), (wide + 0.3, deep + 0.3, h + 0.1), (-0.3, deep + 0.3, h + 0.1)], [(0, 1, 2, 3), (3, 2, 4, 5), (0, 3, 5), (1, 4, 2)], at)
    for _ in range(max(1, int(wide / 9))):
        x = rnd.uniform(1, wide - 2)
        box("brick3", x, deep * 0.4, h, x + 0.9, deep * 0.4 + 1.6, h + roof + rnd.uniform(0.7, 1.5), at)
    n = max(1, int(wide / bay))
    for f in range(floors):
        z = f * tall + 0.9
        if f:
            box("stone2", -0.02, -0.1, z - 0.45, wide + 0.02, 0.1, z - 0.27, at)
        for k in range(n):
            x = (k + 0.5) * wide / n
            ww, hh = 0.55, 2.2 if f < floors - 1 or floors < 3 else 1.3
            box("stone", x - ww - 0.16, -0.07, z - 0.12, x + ww + 0.16, 0.1, z + hh + 0.2, at)
            box("lit" if rnd.random() < light else "pane", x - ww, -0.1, z, x + ww, 0.1, z + hh, at)
            if shutters:
                for s in (-1, 1):
                    box("shut", min(x + s * ww, x + s * (ww + 0.52)), -0.17, z - 0.03, max(x + s * ww, x + s * (ww + 0.52)), 0, z + hh + 0.03, at)


def tree(x, y, z, size=1.0):
    r = random.Random(int(x * 31 + y * 17))
    lathe("bark", x, y, [(0.32 * size, z - 0.3), (0.2 * size, z + 4.5 * size), (0.1 * size, z + 7 * size)], 8)
    V, F, V2, F2 = [], [], [], []
    for _ in range(9):
        c = Vector((x + r.gauss(0, 1.5) * size, y + r.gauss(0, 1.5) * size, z + (6.6 + r.gauss(0, 1.5)) * size))
        rad = r.uniform(1.5, 2.5) * size
        for _ in range(420):
            d = Vector((r.gauss(0, 1), r.gauss(0, 1), r.gauss(0, 1))).normalized()
            p = c + d * rad * r.uniform(0.72, 1.06)
            u = (d.cross(Vector((r.gauss(0, 1), r.gauss(0, 1), r.gauss(0, 1))))).normalized() * 0.21 * size
            v = (d + Vector((r.gauss(0, 0.7), r.gauss(0, 0.7), r.gauss(0, 0.7)))).cross(u).normalized() * 0.21 * size
            A, B = (V, F) if r.random() < 0.6 else (V2, F2)
            n = len(A)
            A += [p - u - v, p + u - v, p + u + v, p - u + v]
            B.append((n, n + 1, n + 2, n + 3))
    put("leaf", V, F)
    put("leaf2", V2, F2)


def quay(a, b, top, back=40.0, lampsevery=17.0):
    """a wall of brick from a to b along the water (the bank on the left of the way), stone along its edge, a path at its foot"""
    a, b = Vector((*a, 0)), Vector((*b, 0))
    long = (b - a).length
    at = Matrix.Translation(a) @ Matrix.Rotation(math.atan2((b - a).y, (b - a).x), 4, "Z")
    box("brick", 0, 0, -2, long, 1, top, at)
    box("road", 0, 0.5, top - 1, long, back, top, at)
    box("stone", 0, -0.35, top - 0.1, long, 0.7, top + 0.35, at)
    box("brick2", 0, -0.05, top + 0.35, long, 0.45, top + 1.0, at)
    box("stone", 0, -0.2, top + 1.0, long, 0.6, top + 1.2, at)
    box("wet", 0, -4.5, -2, long, 0, 0.7, at)
    box("stone2", 0, -4.7, 0.7, long, 0, 1.15, at)
    k = 6.0
    while k < long:
        box("stone2", k, -0.6, 0, k + 1.1, 0.1, top - 0.1, at)
        k += 12
    k = 9.0
    while k < long:
        lamp(at @ Vector((k, 0.2, top + 1.2)))
        k += lampsevery
    return at, long


# ── where the river runs: towards us, and beyond the bridge away to the left ──
B = place(2, 116, 11)
bridge(B)
TOP = 8.6

# the left bank, brick houses over their planes
L, long = quay((-33, -12), (-84, 112), TOP)
x = 2.0
walls = ["brick2", "wash", "brick", "brick3", "brick2", "wash"]
for i in range(8):
    w = rnd.uniform(11, 17)
    if x + w > long:
        break
    house(L @ place(x, 15, 0, TOP), w, rnd.choice((4, 4, 5)), walls[i % 6], light=0.32)
    x += w + 0.02
for k in range(14):
    p = L @ Vector((6 + k * 9.2, 6.2 + rnd.uniform(-0.6, 0.6), TOP))
    tree(p.x, p.y, TOP, rnd.uniform(0.95, 1.25))
L2, long = quay((-86, 128), (-190, 350), TOP)
x = 3.0
while x < long - 18:
    w = rnd.uniform(12, 19)
    house(L2 @ place(x, 12, 0, TOP), w, rnd.choice((3, 4, 4)), walls[int(x) % 6], light=0.3)
    x += w

# the right bank: the hospital of La Grave along the water, and its dome
R, long = quay((-30, 352), (92, 134), TOP, 60)
G = R @ place(0, 13, 0, TOP)
x = 22.0
while x < long - 24:
    w = 21.0
    house(G @ place(x, 0), w, 3, "brick2" if int(x / 21) % 2 else "brick", 4.0, 13, 3.0, shutters=False, light=0.4, roof=3.2)
    x += w
for k in range(17):
    p = R @ Vector((14 + k * 14.5 + rnd.uniform(-2, 2), 6.4, TOP))
    if k % 4 != 1:
        tree(p.x, p.y, TOP, rnd.uniform(0.7, 0.95))
dx, dy = 74, 212
lathe("brick2", dx, dy, [(15.2, 8), (15.2, 27), (15.9, 27.2), (15.9, 28), (14.2, 28.2)], 8, a0=0.2)
lathe("brick", dx, dy, [(13, 28), (13, 37.6)], 48)
lathe("stone", dx, dy, [(13.1, 28.1), (13.7, 28.3), (13.7, 29.1), (13.1, 29.2)], 48)
lathe("stone", dx, dy, [(13.1, 36.9), (14.1, 37.5), (14.1, 38.4), (12.6, 38.6)], 48)
for k in range(16):
    t = 2 * math.pi * (k + 0.5) / 16
    M = place(dx, dy) @ Matrix.Rotation(t, 4, "Z")
    box("stone", 12.9, -0.62, 29.1, 13.5, 0.62, 37.2, M @ Matrix.Rotation(math.pi / 16, 4, "Z"))
    box("stone", 12.9, -1.15, 30.3, 13.25, 1.15, 35.7, M)
    box("lit" if k % 3 else "pane", 12.95, -0.8, 30.7, 13.3, 0.8, 35.3, M)
prof = [(12.7 * math.cos(a) ** 0.86, 38.5 + 13.6 * math.sin(a)) for a in [math.pi / 2 * i / 22 for i in range(21)]]
lathe("copper", dx, dy, prof, 64)
for k in range(16):
    t = 2 * math.pi * k / 16
    V = []
    for r, z in prof:
        for s in (-0.02, 0.02):
            V.append((dx + (r + 0.28) * math.cos(t + s), dy + (r + 0.28) * math.sin(t + s), z + 0.1))
    put("copper2", V, [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(len(prof) - 1)])
lathe("stone", dx, dy, [(2.7, 51.6), (2.7, 52.3), (2.3, 52.4)], 24)
lathe("lit", dx, dy, [(1.5, 52.2), (1.5, 55.8)], 16)
for k in range(8):
    M = place(dx, dy) @ Matrix.Rotation(2 * math.pi * k / 8, 4, "Z")
    box("stone", 1.75, -0.25, 52.2, 2.2, 0.25, 55.9, M)
lathe("copper", dx, dy, [(2.6, 55.8), (2.6, 56.2), (2.0, 57.2), (0.9, 58.2), (0.25, 58.9), (0.12, 61.5)], 24)
for k in range(5):
    house(place(dx - 26 + k * 17, dy + 22, -8, TOP), 16, 3, walls[k % 6], light=0.3)

# far away: a last bank, roofs, and the tower of Saint-Sernin
for x in range(-420, 330, 13):
    h = rnd.uniform(9, 18)
    y = 372 + rnd.uniform(0, 26)
    box("far", x, y, 0, x + rnd.uniform(10, 15), y + 12, h)
    put("tile", [(x - 1, y - 1, h), (x + 15, y - 1, h), (x + 15, y + 6, h + 3), (x - 1, y + 6, h + 3)], [(0, 1, 2, 3)])
    for _ in range(3):
        box("lit" if rnd.random() < 0.6 else "pane", (a := x + rnd.uniform(1, 9)), y - 0.3, (b := rnd.uniform(3, h - 3)), a + 1.1, y + 1, b + 1.7)
box("brick3", -460, 366, -2, 400, 372, 4.2)
box("stone", -460, 365.6, 4.2, 400, 372, 4.8)
for k in range(44):
    tree(-330 + k * 13 + rnd.uniform(-4, 4), 369, 4, rnd.uniform(0.9, 1.5))
sx, sy = 4, 470
z, r = 16.0, 8.4
for k in range(5):
    lathe("brick3", sx, sy, [(r, z), (r, z + 6.6), (r + 0.5, z + 6.7), (r + 0.5, z + 7.4), (r - 1, z + 7.4)], 8, a0=math.pi / 8)
    for q in range(8):
        M = place(sx, sy) @ Matrix.Rotation(2 * math.pi * q / 8, 4, "Z")
        for s in (-1, 1):
            box("pane", r * 0.9, s * r * 0.17 - 0.7, z + 1.6, r * 0.94, s * r * 0.17 + 0.7, z + 5.6, M)
    z, r = z + 7.4, r - 0.75
lathe("tile", sx, sy, [(r + 0.4, z), (0.2, z + 17), (0.05, z + 21)], 8, a0=math.pi / 8)
put("hill", [(-900, 900, -5), (-500, 900, 50), (-120, 900, 34), (180, 900, 58), (520, 900, 40), (1200, 900, -5)], [(0, 1, 2, 3, 4, 5)])

for name, (V, F) in bag.items():
    me = bpy.data.meshes.new(name)
    me.from_pydata(V, [], F)
    me.materials.append(MAT[name])
    if name in ("copper",):
        me.shade_smooth()
    C.link(bpy.data.objects.new(name, me))
print(sum(len(f) for _, f in bag.values()), "faces", len(lamps), "lamps", flush=True)

# ── the light: an even sky, a sun on either side, and the lamps; each one's share is kept apart ──
S.render.engine = "CYCLES"
S.cycles.device = "CPU"
S.cycles.use_denoising = False
S.cycles.max_bounces = 3
S.cycles.diffuse_bounces = 2
S.render.film_transparent = True
S.render.resolution_x, S.render.resolution_y = W, H
S.view_settings.view_transform = "Raw"
vl = S.view_layers[0]
w = S.world = bpy.data.worlds.new("w")
w.use_nodes = True
w.node_tree.nodes["Background"].inputs[0].default_value = (1, 1, 1, 1)


def sun(name, way, power):
    d = bpy.data.lights.new(name, "SUN")
    d.energy, d.angle = power, 0.01
    o = bpy.data.objects.new(name, d)
    o.rotation_euler = Vector(way).to_track_quat("Z", "Y").to_euler()
    C.link(o)
    return o


# (seen from the window the real sun stands before us: from a little behind us it would light every front, from there none.
#  Along them is where they look best)
suns = {"left": sun("left", (-0.86, -0.2, 0.52), math.pi), "right": sun("right", (0.86, -0.24, 0.52), math.pi)}
glows = []
for x, y, z in lamps:
    d = bpy.data.lights.new("lamp", "POINT")
    d.energy, d.shadow_soft_size = 900, 0.3
    o = bpy.data.objects.new("lamp", d)
    o.location = (x, y - 0.4, z)
    C.link(o)
    glows.append(o)
for z, y in ((1.6, -6.5),):
    # at the foot of each pier, up along the brick
    for k in range(-3, 5):
        d = bpy.data.lights.new("foot", "SPOT")
        d.energy, d.spot_size, d.spot_blend, d.shadow_soft_size = 5200, 1.9, 1, 0.2
        o = bpy.data.objects.new("foot", d)
        o.location = B @ Vector((k * 24 - 12, -11, 0.8))
        o.rotation_euler = (o.location - (B @ Vector((k * 24 - 12, 1, 7.5)))).to_track_quat("Z", "Y").to_euler()
        C.link(o)
        glows.append(o)
for a in (-2.4, -0.9):
    d = bpy.data.lights.new("dome", "SPOT")
    d.energy, d.spot_size, d.spot_blend = 90000, 0.9, 1
    o = bpy.data.objects.new("dome", d)
    o.location = (dx + 42 * math.cos(a), dy + 42 * math.sin(a), 24)
    o.rotation_euler = (o.location - Vector((dx, dy, 44))).to_track_quat("Z", "Y").to_euler()
    C.link(o)
    glows.append(o)

cam = bpy.data.cameras.new("eye")
cam.sensor_fit, cam.sensor_width, cam.lens = "HORIZONTAL", 36, 36 / WIDE
cam.clip_end, cam.clip_start = 3000, 0.5
eye = bpy.data.objects.new("eye", cam)
eye.rotation_euler = (math.pi / 2, 0, 0)
C.link(eye)
S.camera = eye
cam.shift_x = 0.5 - AHEAD
SHIFT = (0.5 - HORIZON) * H / W

clay = bpy.data.materials.new("clay")
clay.use_nodes = True
bs = clay.node_tree.nodes["Principled BSDF"]
bs.inputs["Base Color"].default_value = (0.5, 0.5, 0.5, 1)
bs.inputs["Roughness"].default_value = 1
bs.inputs["Specular IOR Level"].default_value = 0


def reads(name, make):
    """a material that says something about a place rather than being lit"""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    em, out = nt.nodes.new("ShaderNodeEmission"), nt.nodes.new("ShaderNodeOutputMaterial")
    nt.links.new(em.outputs[0], out.inputs[0])
    d = nt.nodes.new("ShaderNodeCameraData").outputs["View Z Depth"]
    k = nt.nodes.new("ShaderNodeMath")
    k.operation = "MULTIPLY"
    k.inputs[1].default_value = make
    nt.links.new(d, k.inputs[0])
    if make < 0:
        e = nt.nodes.new("ShaderNodeMath")
        e.operation = "EXPONENT"
        nt.links.new(k.outputs[0], e.inputs[0])
        k = e
    nt.links.new(k.outputs[0], em.inputs[0])
    return m


FAR, AIR = reads("far away", 1.0), reads("air", -1 / 420)


def bare(what):
    """every colour as it is ("paint"), or only what shines by itself ("glow"); None: lit again"""
    for m in MAT.values():
        nt = m.node_tree
        b, out = nt.nodes["Principled BSDF"], next(n for n in nt.nodes if n.type == "OUTPUT_MATERIAL")
        em = nt.nodes.get("bare") or nt.nodes.new("ShaderNodeEmission")
        em.name = "bare"
        for l in list(em.inputs[0].links):
            nt.links.remove(l)
        if what == "paint":
            nt.links.new(b.inputs["Base Color"].links[0].from_socket, em.inputs[0])
        elif what:
            em.inputs[0].default_value = [b.inputs["Emission Strength"].default_value] * 3 + [1]
        nt.links.new((em if what else b).outputs[0], out.inputs[0])


def shoot(name, under, spp, only=None, over=None, size=1):
    """one share of the light; `under`: from as deep below the water as the eye is above it, which is what it mirrors"""
    eye.location = (0, 0, -EYE if under else EYE)
    cam.shift_y = -SHIFT if under else SHIFT
    vl.material_override = over
    w.node_tree.nodes["Background"].inputs[1].default_value = 1 if only == "sky" else 0
    for n, o in suns.items():
        o.hide_render = only != n
    for o in glows:
        o.hide_render = only != "lamps"
    S.cycles.samples = spp
    S.cycles.use_denoising = only is not None
    S.render.resolution_x, S.render.resolution_y = W * size, H * size
    S.render.image_settings.file_format = "OPEN_EXR"
    S.render.image_settings.color_mode = "RGBA"
    S.render.image_settings.color_depth = "32"
    S.render.filepath = f = f"{TMP}/{name}{'-u' if under else ''}.exr"
    bpy.ops.render.render(write_still=True)
    im = bpy.data.images.load(f)
    im.colorspace_settings.name = "Non-Color"
    q = np.empty(W * H * size * size * 4, np.float32)
    im.pixels.foreach_get(q)
    bpy.data.images.remove(im)
    q = q.reshape(H * size, W * size, 4)
    print(name, under, flush=True)
    # (from below, everything stands on its head)
    return q if under else q[::-1]


def look(under):
    bare("paint")
    colour = shoot("paint", under, 24)
    bare("glow")
    glow = shoot("glow", under, 24)[..., 0]
    air = shoot("air", under, 16, over=AIR)
    bare(None)
    lit = {k: shoot(k, under, SPP, k, clay)[..., :3].mean(-1) * 2 for k in ("sky", "left", "right", "lamps")}
    there = np.clip(colour[..., 3], 0, 1)
    return dict(paint=colour[..., :3], there=there, haze=np.where(there > 0, 1 - air[..., 0] / np.maximum(air[..., 3], 1e-4), 1), lamps=lit["lamps"] * 0.5 + glow * 1.0, sky=lit["sky"], left=lit["left"], right=lit["right"])


above, below = look(False), look(True)
# the river: where nothing stands between the eye and it
d = shoot("depth", False, 1, over=FAR, size=2)
d = np.where(d[..., 3] > 0.5, d[..., 0], 1e9)
down = (HORIZON - 1 + (np.arange(H * 2) + 0.5) / (H * 2)) * WIDE * H / W
river = (down[:, None] > 1e-4) & (EYE / np.maximum(down, 1e-6)[:, None] < d)
river = river.reshape(H, 2, W, 2).mean((1, 3))
m = {k: above[k] * (1 - (river[..., None] if k == "paint" else river)) + below[k] * (river[..., None] if k == "paint" else river) for k in above}
print({k: (round(float(np.percentile(v, 50)), 3), round(float(np.percentile(v, 99.5)), 3)) for k, v in m.items()}, flush=True)
np.savez(f"{TMP}/all.npz", river=river, **m)


def spill(v, there):
    """what lies past an edge takes the edge's own colour, so that none of the dark behind it shows in a smaller copy"""
    import cv2

    # (what the camera gives is thinned out along the edges already)
    a, b = v.copy(), there.copy()
    out, w = a.copy(), b.copy()
    for r in (3, 9, 27, 81):
        out += cv2.GaussianBlur(a, (0, 0), r).reshape(a.shape) * 1e-2 / r
        w += cv2.GaussianBlur(b, (0, 0), r) * 1e-2 / r
    return out / np.maximum(w, 1e-6)[..., None]


code = lambda v: np.clip(v, 0, 1) ** (1 / 2.2)
there = m["there"].astype(np.float32)
light = spill(np.stack([m["sky"] * 0.8, m["left"] * 0.5, m["right"] * 0.5], -1).astype(np.float32), there)
place_ = np.stack([spill(m["lamps"][..., None].astype(np.float32), there)[..., 0] * 0.6, there * (1 - 0.25 * river.astype(np.float32)), m["haze"]], -1)
place_[..., 1] **= 2.2
for name, a, q in (("g-paint", spill(m["paint"].astype(np.float32), there), 84), ("g-light", light, 84), ("g-place", place_, 88)):
    im = Image.fromarray((code(a) * 255 + 0.5).astype(np.uint8))
    im.save(os.path.join(OUT, f"{name}.webp"), quality=q, method=6)
    print(name, os.path.getsize(os.path.join(OUT, f"{name}.webp")) // 1024, "KB")
