"""Elliot's Jack Russell, from a photo: white, black folded ears edged in tan, a white blaze, tan cheeks, big dark eyes.

Lying down with the head up. The head, ears, eyelids and tail are their own nodes, so the page can have
it look at you, blink, wag, and put its head on its paws to sleep.
"""
import math
import bpy, bmesh
from mathutils import Matrix, Vector, noise
from kit import picture
import art

WHITE, CREAM, TAN, RUST, BLACK, PINK, GREY = [
    tuple((v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4) for v in (int(h[i : i + 2], 16) / 255 for i in (0, 2, 4)))
    for h in ("f6efe4", "ecdcc6", "cf9560", "a8632f", "211a19", "e2ab96", "b8aaa0")
]


def mix(a, b, k):
    k = max(0.0, min(1.0, k))
    return tuple(p + (q - p) * k for p, q in zip(a, b))


def step(a, b, v):
    k = max(0.0, min(1.0, (v - a) / (b - a)))
    return k * k * (3 - 2 * k)


def skin(blobs, res):
    """a smooth hide over balls: (x, y, z, radius, (sx, sy, sz), turn about x)"""
    mb = bpy.data.metaballs.new("hide")
    mb.resolution = mb.render_resolution = res
    mb.threshold = 0.6
    o = bpy.data.objects.new("hide", mb)
    bpy.context.scene.collection.objects.link(o)
    for x, y, z, r, s, turn in blobs:
        e = mb.elements.new(type="ELLIPSOID")
        e.co = (x, y, z)
        e.radius = r * 1.62
        e.size_x, e.size_y, e.size_z = s
        e.rotation = Matrix.Rotation(turn, 3, "X").to_quaternion()
    bpy.context.view_layer.update()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(o)
    bm = bmesh.new()
    bm.from_mesh(me)
    for _ in range(3):
        bmesh.ops.smooth_vert(bm, verts=bm.verts, factor=0.4, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    return bm


def paint(ob, colour):
    at = ob.data.color_attributes.new("paint", "FLOAT_COLOR", "POINT")
    for i, v in enumerate(ob.data.vertices):
        at.data[i].color = (*colour(v.co), 1)


def body(p):
    n = noise.noise(p * 26) * 0.5 + noise.noise(p * 60) * 0.25
    c = mix(WHITE, CREAM, 0.35 + n)
    # skin shows a little under the thin coat of the belly and legs; a few ticks on the back
    c = mix(c, PINK, 0.32 * step(0.07, 0.02, p.z))
    if p.z > 0.13:
        for x, y in ((0.022, 0.05), (-0.03, 0.13), (0.012, 0.17), (-0.012, 0.0)):
            c = mix(c, GREY, 0.75 * step(0.011, 0.004, math.hypot(p.x - x, p.y - y)))
    return c


def face(p):
    ax = abs(p.x)
    n = noise.noise(p * 95) * 0.006 + noise.noise(p * 260) * 0.003
    c = mix(WHITE, CREAM, 0.3 + n * 40)
    # tan over the cheeks and round the eyes, thinning towards the muzzle
    tan = step(0.007, 0.0165, ax + n) * step(-0.098, -0.066, p.y + n) * step(-0.045, -0.018, p.z + n) * step(0.05, 0.03, p.y)
    c = mix(c, mix(TAN, WHITE, 0.32 * step(-0.05, -0.09, p.y)), tan * 0.92)
    # black over the sides of the head and up to the ears, either side of the blaze
    black = step(0.0065, 0.0125, ax + n) * step(-0.052, -0.032, p.y + n - step(0.03, 0.0, p.z) * 0.012 + max(0, p.z - 0.022) * 1.1) * step(-0.012, 0.006, p.z + n) * step(0.058, 0.044, p.y + n)
    c = mix(c, BLACK, black)
    # the two tan thumbprints over the eyes
    c = mix(c, TAN, 0.85 * step(0.013, 0.006, math.dist((ax, p.y, p.z), (0.023, -0.036, 0.047)) + n))
    # dark rims round the eyes, and grey in the muzzle with the years
    c = mix(c, BLACK, step(0.0185, 0.0135, math.dist((ax, p.y, p.z), (0.0325, -0.056, 0.012))))
    c = mix(c, GREY, 0.35 * step(-0.1, -0.125, p.y) * step(-0.03, -0.01, p.z))
    return c


def ear(t, name, s):
    """a flap that stands, then folds forward: black outside, tan at the edge and inside"""
    e = t.child(name, (s * 0.041, 0.002, 0.05), (0.05, s * 0.26, s * 0.5))
    bm = bmesh.new()
    nu, nv = 14, 22
    rows = []
    edge = {}
    for side in (0, 1):
        g = []
        for j in range(nv + 1):
            v = j / nv
            w = 0.0275 * (1 - v ** 2.6) ** 0.8 * (0.86 + 0.42 * math.sin(min(1, v * 1.7) * math.pi / 2))
            # the spine of the ear: up and out, over the fold, down and forward
            a = -0.25 + 2.75 * step(0.18, 0.56, v)
            if j == 0:
                y = z = 0.0
            else:
                y -= math.sin(a) * 0.094 / nv
                z += math.cos(a) * 0.094 / nv
            r = []
            for i in range(nu + 1):
                u = i / nu * 2 - 1
                cup = (u * u) * 0.009 * (1 - v)
                thick = 0.0016 * (1 - u * u) ** 0.5 * (1 if side == 0 else -1)
                q = bm.verts.new((u * w + s * (0.012 * v), y - cup * math.cos(a) * -1 + thick * math.cos(a), z + cup * math.sin(a) + thick * math.sin(a)))
                edge[q] = (max(abs(u), v ** 3), side)
                r.append(q)
            g.append(r)
        rows.append(g)
        for j in range(nv):
            for i in range(nu):
                f = (g[j][i], g[j][i + 1], g[j + 1][i + 1], g[j + 1][i])
                bm.faces.new(f if side else f[::-1])
    bm.verts.index_update()
    how = {k.index: v for k, v in edge.items()}
    ob = e.mesh(bm, "fur", smooth=180)
    at = ob.data.color_attributes.new("paint", "FLOAT_COLOR", "POINT")
    for i in range(len(ob.data.vertices)):
        k, side = how.get(i, (0, 0))
        c = mix(BLACK, RUST, step(0.8, 0.97, k))
        if side == 1:
            c = mix(mix(PINK, RUST, 0.55), BLACK, 0.25 * step(0.6, 0.2, k))
        at.data[i].color = (*c, 1)


def dog(t):
    I = (1, 1, 1)
    B = [
        (0, -0.1, 0.135, 0.082, (0.92, 1, 1.05), 0), (0, -0.02, 0.122, 0.078, (0.95, 1.1, 0.95), 0),
        (0, 0.07, 0.115, 0.069, (0.98, 1.15, 0.9), 0), (0, 0.155, 0.108, 0.08, (1, 1, 0.98), 0),
        (0, -0.142, 0.19, 0.056, (0.95, 0.95, 1.2), -0.35), (0, -0.166, 0.235, 0.047, (0.95, 0.95, 1.15), -0.3),
        (0, -0.155, 0.1, 0.05, (0.9, 0.8, 1.1), 0),
    ]
    for s in (-1, 1):
        B += [
            (s * 0.058, 0.15, 0.078, 0.067, (0.62, 1.15, 1.0), 0.4), (s * 0.072, 0.1, 0.045, 0.04, (0.8, 1.35, 0.85), 0),
            (s * 0.082, 0.045, 0.021, 0.02, (0.95, 2.3, 0.85), 0), (s * 0.084, 0.0, 0.02, 0.021, (1.05, 1.3, 0.8), 0),
            (s * 0.052, -0.115, 0.1, 0.046, (0.7, 0.95, 1.25), 0), (s * 0.06, -0.12, 0.042, 0.03, (0.85, 1.1, 1.1), 0),
            (s * 0.058, -0.185, 0.026, 0.021, (0.95, 2.1, 0.95), 0), (s * 0.055, -0.25, 0.023, 0.0195, (0.95, 2.0, 0.92), 0),
        ]
        for k in range(4):
            B.append((s * 0.053 + (k - 1.5) * 0.0112, -0.297 - (0.004 if k in (1, 2) else 0), 0.0155, 0.0098, (0.8, 1.55, 1.05), 0))
    ob = t.mesh(skin(B, 0.0085), "fur", smooth=180)
    paint(ob, body)
    for s in (-1, 1):
        for k in range(4):
            t.ball(s * 0.053 + (k - 1.5) * 0.0112, -0.3155 - (0.004 if k in (1, 2) else 0), 0.0115, 0.0032, "claw", (0.75, 1.7, 1), 8)
    # the grey collar, its rose-gold buckle and a tag
    c = t.child("collar", (0, -0.152, 0.2), (0.42, 0, 0))
    c.lathe(0, 0, 0, [(0.0565, -0.0075), (0.0605, -0.007), (0.0605, 0.007), (0.0565, 0.0075)], "collar", 48).scale = (0.97, 1.0, 1)
    c.box(0.03, -0.0535, -0.0085, 0.016, 0.004, 0.017, "rosegold", bevel=0.0015, turn=(0, 0, 0.5))
    g = c.child("tag", (0, -0.0655, -0.0085), (-0.2, 0, 0))
    g.cyl(0, 0.001, -0.0165, 0.0145, 0.0022, "rosegold", 32, turn=(math.pi / 2, 0, 0), bevel=0.0006)
    g.tube([(0.0035 * math.cos(q), 0, 0.0005 + 0.0035 * math.sin(q)) for q in (k * math.pi / 5 for k in range(10))], 0.0007, "steel", 6, closed=True)
    g.sheet(0, -0.0014, -0.0165, 0.0194, 0.0194, picture("tag", art.tag("Poupie"), 0.35))
    # the tail, short and never quite still
    w = t.child("tail", (0, 0.222, 0.125), (0, 0, 0.35))
    ob = w.mesh(skin([(0, 0.012 * k, 0.005 * k + 0.0011 * k * k, 0.0195 - 0.0008 * k, I, 0) for k in range(10)], 0.006), "fur", smooth=180)
    paint(ob, lambda p: mix(WHITE, CREAM, 0.4))
    # the head
    h = t.child("doghead", (0, -0.166, 0.262), (0.04, 0.0, 0.0))
    H = [
        (0, 0.0, 0.018, 0.057, (1.04, 1.05, 0.92), 0), (0, -0.022, 0.02, 0.048, (1.05, 0.95, 0.9), 0),
        (0, 0.02, -0.022, 0.044, (0.95, 1, 1.1), 0),
        (0, -0.07, -0.013, 0.031, (0.92, 1.5, 0.88), 0.08), (0, -0.102, -0.017, 0.0245, (0.95, 1.2, 0.92), 0.05),
        (0, -0.068, -0.034, 0.02, (0.85, 1.7, 0.7), 0.05),
    ]
    for s in (-1, 1):
        H += [(s * 0.027, -0.03, -0.012, 0.031, (0.8, 1.1, 1.0), 0), (s * 0.02, -0.045, 0.028, 0.017, (1.1, 0.9, 0.7), 0), (s * 0.0115, -0.106, -0.0225, 0.0165, (0.9, 1.15, 0.9), 0)]
    ob = h.mesh(skin(H, 0.0038), "fur", smooth=180)
    paint(ob, face)
    # where the hide really is in front of a point, so eyes and nose sit in it and not on it
    from mathutils.bvhtree import BVHTree
    bm = bmesh.new(); bm.from_mesh(ob.data)
    tree = BVHTree.FromBMesh(bm)
    out = lambda x, z: tree.ray_cast(Vector((x, -0.4, z)), Vector((0, 1, 0)))[0]
    for s, n in ((-1, "eyeL"), (1, "eyeR")):
        at = out(s * 0.0305, 0.0125)
        e = h.child(n, (s * 0.0295, at.y + 0.0065, 0.0125), (0, 0, s * 0.38))
        e.ball(0, -0.0018, 0, 0.0128, "eye", (1.05, 0.9, 1), 24)
        e.ball(0, -0.0036, 0, 0.0113, "iris", (1.0, 0.86, 1), 20)
        k = h.child(n.replace("eye", "lid"), (s * 0.0295, at.y + 0.0065, 0.0125), (0, 0, s * 0.38))
        # a lid is the back half of a ball: turned over the top it closes the eye
        bm2 = bmesh.new()
        bmesh.ops.create_uvsphere(bm2, u_segments=20, v_segments=14, radius=0.0138, matrix=Matrix.Rotation(math.pi / 2, 4, "Y"))
        bmesh.ops.delete(bm2, geom=[v for v in bm2.verts if v.co.y < -0.0005], context="VERTS")
        k.root.location.y -= 0.0018
        k.root.rotation_euler.x = 0.3
        o = k.mesh(bm2, "fur", smooth=180)
        paint(o, lambda p: mix(BLACK, TAN, 0.18))
    nose = out(0, -0.008)
    h.ball(0, nose.y + 0.002, -0.0085, 0.0122, "nose", (1.12, 0.8, 0.86), 20)
    for s in (-1, 1):
        h.ball(s * 0.0056, nose.y - 0.0068, -0.0098, 0.0029, "nostril", (1, 0.6, 0.8), 10)
    mouth = [out(x, z) for x, z in ((-0.016, -0.031), (-0.0085, -0.0305), (0, -0.0265), (0.0085, -0.0305), (0.016, -0.031))]
    if all(mouth):
        h.tube([tuple(p + Vector((0, 0.0004, 0))) for p in mouth], 0.0011, "nostril", 6)
    ear(h, "earL", -1)
    ear(h, "earR", 1)
