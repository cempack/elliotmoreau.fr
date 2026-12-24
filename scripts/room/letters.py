"""The name on the wall: paper lanterns in the shape of letters, on two brass rails.

Each letter starts from its outline in Anybody, tall and slender, and swells the
way paper does when it is stretched over a frame. The page draws the ribs, the
grain and the light inside (`washi` in surface.ts); here a letter only knows, on
every corner, how near it is to one of its bulbs.

Needs fonttools, shapely and scipy, and the variable font in cache/Anybody.ttf.
"""
import math, os
import bmesh
import numpy as np
import shapely
from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from mathutils import Vector
from mathutils.geometry import delaunay_2d_cdt
from scipy.ndimage import map_coordinates
from scipy.sparse import coo_matrix
from scipy.sparse.linalg import spsolve
from shapely.geometry import LineString, Point, Polygon
from shapely.ops import unary_union

import kit

# the space between two ribs; the page's shader counts in the same (surface.ts)
RIB = 0.0135
SIZE, LEAD, TRACK = 0.53, RIB * 32, 0.017
KERN = {"El": 0.004, "li": 0.002, "ot": 0.002, "re": -0.002}
# how far the middle of a letter hangs off the wall
OFF = 0.062
CLOSE = 0.0011


def outline(font, ch):
    """the letter as a shape in metres, its corners softened, and how far the next one starts"""
    glyphs, name = font.getGlyphSet(), font.getBestCmap()[ord(ch)]
    pen = DecomposingRecordingPen(glyphs)
    glyphs[name].draw(pen)
    k = SIZE / font["head"].unitsPerEm
    rings, ring = [], []
    for op, a in pen.value:
        if op == "moveTo":
            ring = [a[0]]
        elif op == "lineTo":
            ring.append(a[0])
        elif op == "qCurveTo":
            q = ring[-1]
            for i in range(len(a) - 1):
                b = a[i]
                e = a[i + 1] if i == len(a) - 2 else ((a[i][0] + a[i + 1][0]) / 2, (a[i][1] + a[i + 1][1]) / 2)
                for t in np.linspace(0, 1, 13)[1:]:
                    ring.append(tuple((1 - t) ** 2 * q[j] + 2 * t * (1 - t) * b[j] + t * t * e[j] for j in (0, 1)))
                q = e
        elif op == "closePath":
            rings.append(np.array(ring) * k)

    def turn(c):
        x, y = c.T
        return 0.5 * np.sum(x * np.roll(y, -1) - y * np.roll(x, -1))

    way = np.sign(turn(max(rings, key=lambda c: abs(turn(c)))))
    shape = unary_union([Polygon(c).buffer(0) for c in rings if np.sign(turn(c)) == way])
    holes = [Polygon(c).buffer(0) for c in rings if np.sign(turn(c)) != way]
    if holes:
        shape = shape.difference(unary_union(holes))
    shape = shape.buffer(-0.007, 32).buffer(0.014, 32).buffer(-0.007, 32)
    if ch == "i":
        # its dot is a small round lamp, like the big one in the room
        stem, dot = sorted(shape.geoms, key=lambda g: g.bounds[1])
        wide = dot.bounds[2] - dot.bounds[0]
        shape = unary_union([stem, Point(dot.centroid.x, dot.centroid.y + 0.006).buffer(wide * 0.6, 32)])
    return shape, glyphs[name].width * k


def swell(shape):
    """how far a skin stretched over the outline swells under even pressure, as a function of place"""
    x0, y0, x1, y1 = shape.bounds
    x0, y0 = x0 - 3 * CLOSE, y0 - 3 * CLOSE
    X, Y = np.meshgrid(x0 + CLOSE * np.arange(int((x1 - x0) / CLOSE) + 5), y0 + CLOSE * np.arange(int((y1 - y0) / CLOSE) + 5))
    inside = shapely.contains_xy(shape, X, Y)
    n = int(inside.sum())
    at = -np.ones(inside.shape, int)
    at[inside] = np.arange(n)
    J, I = np.nonzero(inside)
    rows, cols, vals = [np.arange(n)], [np.arange(n)], [np.full(n, 4.0)]
    for dj, di in ((0, 1), (0, -1), (1, 0), (-1, 0)):
        q = at[J + dj, I + di]
        m = q >= 0
        rows.append(np.arange(n)[m])
        cols.append(q[m])
        vals.append(np.full(int(m.sum()), -1.0))
    u = np.zeros(inside.shape)
    u[inside] = spsolve(coo_matrix((np.concatenate(vals), (np.concatenate(rows), np.concatenate(cols))), shape=(n, n)).tocsc(), np.full(n, CLOSE**2))
    return lambda x, y: map_coordinates(u, [(np.asarray(y) - y0) / CLOSE, (np.asarray(x) - x0) / CLOSE], order=1)


def bulbs(shape):
    """small bulbs along the strokes, an even step apart"""
    x0, y0, x1, y1 = shape.bounds
    G = np.array([(x, y) for x in np.arange(x0, x1, 0.006) for y in np.arange(y0, y1, 0.006)])
    deep = shapely.distance(shapely.boundary(shape), shapely.points(G)) * shapely.contains_xy(shape, G[:, 0], G[:, 1])
    G = G[deep > 0.72 * deep.max()]
    out = [G[np.argmin(((G - ((x0 + x1) / 2, (y0 + y1) / 2)) ** 2).sum(1))]]
    while True:
        far = np.min([np.hypot(*(G - b).T) for b in out], 0)
        if far.max() < 0.15:
            return out
        out.append(G[far.argmax()])


def lantern(thing, shape, x, z):
    """one closed piece of paper, its middle OFF the wall"""
    up = swell(shape)
    edge, links, inward = [], [], []
    for ring in (shape.exterior, *shape.interiors):
        n = max(16, int(ring.length / 0.008))
        s = len(edge)
        P = np.array([ring.interpolate(i / n, normalized=True).coords[0] for i in range(n)])
        T = np.roll(P, -1, 0) - np.roll(P, 1, 0)
        N = np.stack([-T[:, 1], T[:, 0]], 1) / np.linalg.norm(T, axis=1, keepdims=True)
        side = shapely.contains_xy(shape, *(P[0] + N[0] * 0.002))
        edge += [tuple(p) for p in P]
        inward += list(N if side else -N)
        links += [(s + i, s + (i + 1) % n) for i in range(n)]
    inner = []
    x0, y0, x1, y1 = shape.bounds
    for k, y in enumerate(np.arange(y0 + 0.003, y1, 0.012)):
        cut = shape.intersection(LineString([(x0 - 1, y), (x1 + 1, y)]))
        for g in getattr(cut, "geoms", [cut]):
            if g.geom_type != "LineString" or g.length < 0.006:
                continue
            a, b = g.bounds[0], g.bounds[2]
            m = max(6, round((b - a) / 0.012))
            inner += [(a + (b - a) * (0.5 - 0.5 * math.cos(math.pi * t / m) if b - a < 0.09 else t / m), y) for t in range(1, m)]
    inner = np.array(inner)
    inner = inner[shapely.distance(shapely.boundary(shape), shapely.points(inner)) > 0.0022]
    co, _, faces, came, _, _ = delaunay_2d_cdt([Vector(p) for p in edge] + [Vector(p) for p in inner], links, [], 0, 1e-7)
    V = np.array([tuple(c) for c in co])
    rim = {i: k for k, o in enumerate(came) for i in o if i < len(edge)}
    height = 0.95 * np.sqrt(2 * np.maximum(up(V[:, 0], V[:, 1]), 0))
    height[list(rim.values())] = 0
    lit = bulbs(shape)

    bm = bmesh.new()
    paint = bm.verts.layers.float_color.new("paint")

    def corner(p, h):
        v = bm.verts.new((x + p[0], -OFF - h, z + p[1]))
        near = min(math.dist(p, b) for b in lit)
        # (a corner's colour is kept as its square root, out of 1)
        v[paint] = (*[(0.32 + 0.74 * math.exp(-((near / 0.055) ** 1.4))) / 1.1] * 3, 1)
        return v

    front = [corner(p, h) for p, h in zip(V, height)]
    for f in faces:
        if len(f) == 3 and shapely.contains_xy(shape, *V[f].mean(0)):
            bm.faces.new([front[i] for i in f])
    # and round the back, as far as anyone could see
    last = [front[rim[i]] for i in range(len(edge))]
    for inset, back in ((0.0035, 0.012), (0.011, 0.019)):
        ring = [corner((p[0] + n[0] * inset, p[1] + n[1] * inset), -back) for p, n in zip(edge, inward)]
        for a, b in links:
            bm.faces.new((last[a], last[b], ring[b], ring[a]))
        last = ring
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    # an open bag has no inside to go by: the front looks at the visitor
    if sum(f.normal.y * f.calc_area() for f in bm.faces if len(f.verts) == 3) > 0:
        bmesh.ops.reverse_faces(bm, faces=bm.faces)
    thing.mesh(bm, "washi", smooth=180, closed=False)


def build(at=(1.44, 0, 2.405)):
    """Elliot over Moreau; `at` is the left edge of both, and the foot of the first line"""
    font = instantiateVariableFont(TTFont(os.path.join(kit.CACHE, "Anybody.ttf")), {"wght": 460, "wdth": 66})
    t = kit.Thing("letters", at)
    for word, foot in (("Elliot", 0), ("Moreau", -LEAD)):
        x, spans = None, []
        for i, ch in enumerate(word):
            shape, step = outline(font, ch)
            x = -shape.bounds[0] if x is None else x
            for piece in getattr(shape, "geoms", [shape]):
                lantern(t, piece, x, foot)
            spans.append((x + shape.bounds[0], x + shape.bounds[2]))
            x += step + TRACK + KERN.get(word[i : i + 2], 0)
        # each word rides on a slim rail, held off the wall like the curtain's
        z, a, b = foot + 0.03, spans[0][0] - 0.035, spans[-1][1] + 0.035
        t.rod((a, -0.034, z), (b, -0.034, z), 0.0036, "brass", 8)
        for q in (a, b):
            t.ball(q, -0.034, z, 0.0085, "brass", seg=14)
        for q in (a + 0.02, (spans[2][1] + spans[3][0]) / 2, b - 0.02):
            t.rod((q, 0, z), (q, -0.034, z), 0.0032, "brass", 8)
            t.cyl(q, 0, z, 0.011, 0.004, "brass", 18, bevel=0.001, turn=(math.pi / 2, 0, 0))
        if foot:
            # the lead goes down behind the picture on the shelf
            t.tube([(b - 0.02, -0.03, z), (b - 0.017, -0.012, z - 0.05), (b - 0.019, -0.008, z - 0.12), (b - 0.017, -0.008, z - 0.3)], 0.0019, "creamdark", 6)
