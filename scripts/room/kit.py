"""Small modelling kit on top of bpy/bmesh: everything in metres, z up, the window wall at y = 0, the visitor at y < 0."""
import math, os
import bpy, bmesh
from mathutils import Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
CACHE = os.path.join(HERE, "cache")
REPO = os.path.dirname(os.path.dirname(HERE))

# name: base colour, roughness, metalness, texture set, size of one tile in metres, how much of the texture's colour shows
MATERIALS = {
    "brick": ("#f0b7a2", 0.9, 0, "medieval_red_brick", 1.9, 1),
    "parquet": ("#ecc9a0", 0.42, 0, "herringbone_parquet", 1.5, 1),
    "plaster": ("#efdfca", 0.95, 0, "painted_plaster_wall", 2.2, 0.25),
    # the room itself: baked in a pale grey, the page gives it the colour of the hour
    "wallpaint": ("#b9b9b9", 0.92, 0, None, 1, 0),
    "floorpaint": ("#b0b0b0", 0.55, 0, None, 1, 0),
    "stone": ("#e6d6bd", 0.85, 0, "painted_plaster_wall", 0.9, 0.35),
    "ceiling": ("#f1e6d6", 0.95, 0, "painted_plaster_wall", 2.6, 0.2),
    "beam": ("#6a5038", 0.7, 0, "oak_veneer_01", 0.8, 1),
    "oak": ("#dfae74", 0.45, 0, "oak_veneer_01", 0.7, 1),
    "walnut": ("#835b3c", 0.36, 0, "oak_veneer_01", 0.55, 1),
    "green": ("#3a6354", 0.5, 0, "oak_veneer_01", 0.6, 0.55),
    "greenin": ("#527a6a", 0.75, 0, "oak_veneer_01", 0.6, 0.5),
    "white": ("#f2ebdd", 0.45, 0, None, 1, 0),
    "shutter": ("#86a9c4", 0.6, 0, None, 1, 0),
    "iron": ("#2b2731", 0.82, 0, None, 1, 0),
    "steel": ("#c9c8c6", 0.28, 1, None, 1, 0),
    "brass": ("#dfa64c", 0.34, 0.5, None, 1, 0),
    "cream": ("#e9dcc0", 0.38, 0, None, 1, 0),
    "creamdark": ("#c9b893", 0.5, 0, None, 1, 0),
    "black": ("#1b191f", 0.45, 0, None, 1, 0),
    "rubber": ("#2a272e", 0.8, 0, None, 1, 0),
    "vinyl": ("#0d0c10", 0.18, 0, None, 1, 0),
    "red": ("#d1402f", 0.3, 0, None, 1, 0),
    "reddark": ("#9c2c22", 0.4, 0, None, 1, 0),
    "coral": ("#ef6a4c", 0.45, 0, None, 1, 0),
    "mustard": ("#e0a02f", 0.5, 0, None, 1, 0),
    "blue": ("#3b6ea5", 0.45, 0, None, 1, 0),
    "navy": ("#24304f", 0.5, 0, None, 1, 0),
    "sage": ("#8fae94", 0.5, 0, None, 1, 0),
    "terracotta": ("#c46d48", 0.8, 0, None, 1, 0),
    "leather": ("#8a4f2d", 0.5, 0, None, 1, 0),
    "clothbrown": ("#5a4030", 0.75, 0, None, 1, 0),
    "clothgreen": ("#34483c", 0.75, 0, None, 1, 0),
    "clothwine": ("#55303a", 0.75, 0, None, 1, 0),
    "clothgrey": ("#8c8371", 0.75, 0, None, 1, 0),
    "paper": ("#f7efdc", 0.9, 0, None, 1, 0),
    "page": ("#efe3c8", 0.95, 0, None, 1, 0),
    "tagpaper": ("#f6e7c6", 0.9, 0, None, 1, 0),
    "cork": ("#c08f5c", 0.95, 0, None, 1, 0),
    "glass": ("#e8f3f3", 0.05, 0, None, 1, 0),
    "linen": ("#f3eadb", 0.95, 0, "rough_linen", 0.5, 0.3),
    "velvet": ("#c0563c", 0.9, 0, "velour_velvet", 0.6, 0.2),
    "fur": ("#f3ead9", 0.95, 0, None, 1, 0),
    "claw": ("#c9a592", 0.5, 0, None, 1, 0),
    "collar": ("#a9abb0", 0.8, 0, None, 1, 0),
    "rosegold": ("#f0a98a", 0.34, 0.25, None, 1, 0),
    "eye": ("#1a0f0b", 0.06, 0, None, 1, 0),
    "iris": ("#2e1a10", 0.08, 0, None, 1, 0),
    "nose": ("#181314", 0.32, 0, None, 1, 0),
    "nostril": ("#050404", 0.7, 0, None, 1, 0),
    "dogink": ("#2b1f27", 0.62, 0, None, 1, 0),
    "dogcream": ("#fff3dc", 0.62, 0, None, 1, 0),
    "dogwhite": ("#fbf4e6", 0.62, 0, None, 1, 0),
    "tennis": ("#c9d845", 0.8, 0, None, 1, 0),
    "dogshade": ("#dcbfae", 0.62, 0, None, 1, 0),
    "dogtan": ("#dc8f49", 0.62, 0, None, 1, 0),
    "dogrust": ("#a85f2c", 0.62, 0, None, 1, 0),
    "dogtongue": ("#ef8f8a", 0.5, 0, None, 1, 0),
    "champagne": ("#cbb995", 0.36, 0, None, 1, 0),
    "mushroom": ("#e2623f", 0.3, 0, None, 1, 0),
    "dognose": ("#130f14", 0.2, 0, None, 1, 0),
    "dogvinyl": ("#fbf5ea", 0.32, 0, None, 1, 0),
    "furbrown": ("#a9622f", 0.95, 0, None, 1, 0),
    "leaf": ("#4d7f42", 0.6, 0, None, 1, 0),
    "soil": ("#3a2a22", 1, 0, None, 1, 0),
    "petal": ("#e4475a", 0.7, 0, None, 1, 0),
    "glasspost": ("#cfd8d8", 0.15, 0, None, 1, 0),
    # lit from inside: the page drives how bright
    # the board over the desk: its discs, and the tube that lights them
    "dots": ("#3a3020", 0.6, 0, None, 1, 0),
    "tube": ("#fff2dc", 0.6, 0, None, 1, 0),
    "lampglow": ("#ffd9a0", 0.6, 0, None, 1, 0),
    "lantern": ("#fff0d6", 0.9, 0, None, 1, 0),
}
GLOW = {"tube": ((1.0, 0.8, 0.56), 9.0), "lampglow": ((1.0, 0.62, 0.28), 14.0), "lantern": ((1.0, 0.72, 0.42), 3.2)}


def srgb(h):
    h = h.lstrip("#")
    c = [int(h[i : i + 2], 16) / 255 for i in (0, 2, 4)]
    return [v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c] + [1]


def material(name):
    m = bpy.data.materials.get(name)
    if m:
        return m
    colour, rough, metal, tex, size, show = MATERIALS[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = srgb(colour)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    if name == "fur":
        # its colours are painted on the mesh, with the grain of a short coat
        at = nt.nodes.new("ShaderNodeVertexColor")
        at.layer_name = "paint"
        nt.links.new(at.outputs[0], b.inputs["Base Color"])
        grain = nt.nodes.new("ShaderNodeTexNoise")
        grain.inputs["Scale"].default_value = 420
        bump = nt.nodes.new("ShaderNodeBump")
        bump.inputs["Strength"].default_value = 0.35
        bump.inputs["Distance"].default_value = 0.002
        nt.links.new(grain.outputs[0], bump.inputs["Height"])
        nt.links.new(bump.outputs[0], b.inputs["Normal"])
    if name in ("velvet", "linen", "fur"):
        b.inputs["Sheen Weight"].default_value = 0.5
    if name == "glass":
        b.inputs["Transmission Weight"].default_value = 1
        b.inputs["IOR"].default_value = 1.05
    if name in ("red", "cream", "green", "white", "walnut", "oak"):
        b.inputs["Coat Weight"].default_value = 0.25
        b.inputs["Coat Roughness"].default_value = 0.2
    if tex:
        uv = nt.nodes.new("ShaderNodeUVMap")
        uv.uv_map = "UVMap"

        def image(kind, colourspace):
            n = nt.nodes.new("ShaderNodeTexImage")
            n.image = bpy.data.images.load(f"{CACHE}/{tex}/{kind}.jpg", check_existing=True)
            n.image.colorspace_settings.name = colourspace
            nt.links.new(uv.outputs[0], n.inputs[0])
            return n

        d = image("diffuse", "sRGB")
        # the tint goes over the texture's own colour, or over its light and dark alone
        mix = nt.nodes.new("ShaderNodeMix")
        mix.data_type = "RGBA"
        mix.blend_type = "MULTIPLY"
        mix.inputs["Factor"].default_value = show
        mix.inputs["A"].default_value = srgb(colour)
        gain = nt.nodes.new("ShaderNodeHueSaturation")
        gain.inputs["Value"].default_value = 2.1 if show >= 0.9 else 1.6
        gain.inputs["Saturation"].default_value = {"brick": 0.62, "parquet": 0.72}.get(name, 1.0)
        nt.links.new(d.outputs[0], gain.inputs["Color"])
        nt.links.new(gain.outputs[0], mix.inputs["B"])
        nt.links.new(mix.outputs["Result"], b.inputs["Base Color"])
        n = nt.nodes.new("ShaderNodeNormalMap")
        n.uv_map = "UVMap"
        n.inputs[0].default_value = 1.0
        nt.links.new(image("nor_gl", "Non-Color").outputs[0], n.inputs["Color"])
        nt.links.new(n.outputs[0], b.inputs["Normal"])
        if name == "brick" or name == "parquet":
            sep = nt.nodes.new("ShaderNodeSeparateColor")
            nt.links.new(image("arm", "Non-Color").outputs[0], sep.inputs[0])
            nt.links.new(sep.outputs["Green"], b.inputs["Roughness"])
    if name in GLOW:
        c, k = GLOW[name]
        b.inputs["Emission Color"].default_value = (*c, 1)
        b.inputs["Emission Strength"].default_value = k
        m["glow"] = k
    return m


def picture(name, path, rough=0.7, glow=0.0, interpolation="Closest"):
    """a material showing one picture over the whole face"""
    m = bpy.data.materials.get(name)
    if m:
        return m
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes["Principled BSDF"]
    t = nt.nodes.new("ShaderNodeTexImage")
    t.image = bpy.data.images.load(path, check_existing=True)
    t.interpolation = interpolation
    nt.links.new(t.outputs[0], b.inputs["Base Color"])
    b.inputs["Roughness"].default_value = rough
    if glow:
        nt.links.new(t.outputs[0], b.inputs["Emission Color"])
        b.inputs["Emission Strength"].default_value = glow
        m["glow"] = glow
    m["picture"] = os.path.basename(path)
    return m


class Thing:
    """a named part of the room: its pieces share an empty, so the page can find, light and move it"""

    def __init__(self, name, at=(0, 0, 0), turn=0.0, scale=1.0):
        self.name = name
        self.root = bpy.data.objects.new(name, None)
        self.root.location = at
        self.root.rotation_euler = (0, 0, turn)
        self.root.scale = (scale,) * 3
        bpy.context.scene.collection.objects.link(self.root)
        self.n = 0

    def child(self, name, at=(0, 0, 0), turn=(0, 0, 0)):
        t = Thing.__new__(Thing)
        t.name = name
        t.root = bpy.data.objects.new(name, None)
        t.root.location = at
        t.root.rotation_euler = turn
        t.root.parent = self.root
        bpy.context.scene.collection.objects.link(t.root)
        t.n = 0
        return t

    def mesh(self, bm, mat, at=None, smooth=35, uv="box", closed=True):
        """takes a bmesh built around the origin; `at` places it inside the thing. Loose flat faces keep the side they were drawn on with closed=False"""
        if closed:
            bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        if uv == "box":
            box_uv(bm, MATERIALS[mat][4] if isinstance(mat, str) else 1)
        self.n += 1
        me = bpy.data.meshes.new(f"{self.name}.{self.n}")
        bm.to_mesh(me)
        bm.free()
        me.materials.append(material(mat) if isinstance(mat, str) else mat)
        o = bpy.data.objects.new(me.name, me)
        bpy.context.scene.collection.objects.link(o)
        if at is not None:
            o.matrix_local = at if isinstance(at, Matrix) else Matrix.Translation(at)
        o.parent = self.root
        if smooth is not None:
            me.shade_smooth()
            me.set_sharp_from_angle(angle=math.radians(smooth))
        return o

    # ── solids ──
    def box(self, x, y, z, w, d, h, mat, bevel=0.004, turn=(0, 0, 0), seg=2, uv="box"):
        """stands on z, centred on x and y"""
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=1)
        bmesh.ops.scale(bm, vec=(w, d, h), verts=bm.verts)
        if bevel:
            bmesh.ops.bevel(bm, geom=bm.edges[:], offset=min(bevel, w / 2.2, d / 2.2, h / 2.2), segments=seg, profile=0.5, affect="EDGES")
        m = Matrix.Translation((x, y, z + h / 2)) @ rot(turn)
        return self.mesh(bm, mat, m, uv=uv)

    def lathe(self, x, y, z, profile, mat, seg=32, turn=(0, 0, 0), smooth=40):
        """profile: [(radius, height), …] from the bottom up"""
        bm = bmesh.new()
        rings = []
        for r, h in profile:
            if r < 1e-5:
                rings.append([bm.verts.new((0, 0, h))])
            else:
                rings.append([bm.verts.new((r * math.cos(a), r * math.sin(a), h)) for a in (2 * math.pi * i / seg for i in range(seg))])
        for a, b in zip(rings, rings[1:]):
            for i in range(seg):
                j = (i + 1) % seg
                if len(a) == 1 and len(b) == 1:
                    break
                if len(a) == 1:
                    bm.faces.new((a[0], b[j], b[i]))
                elif len(b) == 1:
                    bm.faces.new((a[i], a[j], b[0]))
                else:
                    bm.faces.new((a[i], a[j], b[j], b[i]))
        for ring in (rings[0], rings[-1]):
            if len(ring) > 1 and profile[0 if ring is rings[0] else -1][0] > 0:
                try:
                    bm.faces.new(ring)
                except ValueError:
                    pass
        return self.mesh(bm, mat, Matrix.Translation((x, y, z)) @ rot(turn), smooth=smooth)

    def cyl(self, x, y, z, r, h, mat, seg=28, bevel=0.002, turn=(0, 0, 0), r1=None):
        r1 = r if r1 is None else r1
        b = min(bevel, h / 2.2, r / 2.2, max(r1, 0.0005) / 2.2)
        return self.lathe(x, y, z, [(max(r - b, 0), 0), (r, b), (r1, h - b), (max(r1 - b, 0), h)], mat, seg, turn)

    def ball(self, x, y, z, r, mat, scale=(1, 1, 1), seg=24):
        bm = bmesh.new()
        bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=max(8, seg // 2), radius=r)
        bmesh.ops.scale(bm, vec=scale, verts=bm.verts)
        return self.mesh(bm, mat, (x, y, z), smooth=80)

    def tube(self, pts, r, mat, seg=10, closed=False, smooth_path=True):
        """a round rod through points"""
        P = [Vector(p) for p in pts]
        if smooth_path and len(P) > 2:
            P = spline(P, closed)
        bm = bmesh.new()
        rings = []
        up = Vector((0, 0, 1))
        n = len(P)
        prev = None
        for i, p in enumerate(P):
            a = P[(i - 1) % n] if closed or i else p
            b = P[(i + 1) % n] if closed or i < n - 1 else p
            t = (b - a).normalized()
            if prev is None:
                s = t.cross(up)
                if s.length < 0.05:
                    s = t.cross(Vector((1, 0, 0)))
            else:
                s = prev - t * prev.dot(t)
            s.normalize()
            prev = s
            q = t.cross(s)
            rings.append([bm.verts.new(p + s * r * math.cos(k) + q * r * math.sin(k)) for k in (2 * math.pi * j / seg for j in range(seg))])
        for i in range(n if closed else n - 1):
            a, b = rings[i], rings[(i + 1) % n]
            for j in range(seg):
                bm.faces.new((a[j], a[(j + 1) % seg], b[(j + 1) % seg], b[j]))
        if not closed:
            bm.faces.new(rings[0])
            bm.faces.new(rings[-1])
        return self.mesh(bm, mat, smooth=50)

    def rod(self, a, b, r, mat, seg=10):
        return self.tube([a, b], r, mat, seg, smooth_path=False)

    def slab(self, pts, depth, mat, at=(0, 0, 0), turn=(0, 0, 0), bevel=0.002):
        """a flat outline in x–z, pushed back along y"""
        bm = bmesh.new()
        f = bm.faces.new([bm.verts.new((x, 0, z)) for x, z in pts])
        r = bmesh.ops.extrude_face_region(bm, geom=[f])
        bmesh.ops.translate(bm, vec=(0, depth, 0), verts=[v for v in r["geom"] if isinstance(v, bmesh.types.BMVert)])
        if bevel:
            bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bevel, segments=2, profile=0.5, affect="EDGES")
        return self.mesh(bm, mat, Matrix.Translation(at) @ rot(turn))

    def sheet(self, x, y, z, w, h, mat, turn=(0, 0, 0), bulge=0.0, n=1):
        """a picture plane facing the visitor, its uv filling it"""
        bm = bmesh.new()
        uv = bm.loops.layers.uv.new("UVMap")
        V = [[bm.verts.new(((i / n - 0.5) * w, -bulge * (1 - (2 * i / n - 1) ** 2) * (1 - (2 * j / n - 1) ** 2) if n > 1 else 0, (j / n - 0.5) * h)) for i in range(n + 1)] for j in range(n + 1)]
        for j in range(n):
            for i in range(n):
                f = bm.faces.new((V[j][i], V[j][i + 1], V[j + 1][i + 1], V[j + 1][i]))
                for l, (a, b) in zip(f.loops, ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1))):
                    l[uv].uv = (a / n, b / n)
        return self.mesh(bm, mat, Matrix.Translation((x, y, z)) @ rot(turn), smooth=80, uv="own")


    def round(self, x, y, z, r, mat, seg=48):
        """a printed disc lying flat, its picture square around it"""
        bm = bmesh.new()
        uv = bm.loops.layers.uv.new("UVMap")
        ring = [(math.cos(k * math.tau / seg), math.sin(k * math.tau / seg)) for k in range(seg)]
        o, v = bm.verts.new((0, 0, 0)), [bm.verts.new((a * r, b * r, 0)) for a, b in ring]
        for k in range(seg):
            n = (k + 1) % seg
            f = bm.faces.new((o, v[k], v[n]))
            for l, (a, b) in zip(f.loops, ((0, 0), ring[k], ring[n])):
                l[uv].uv = (0.5 + a / 2, 0.5 + b / 2)
        return self.mesh(bm, mat, Matrix.Translation((x, y, z)), smooth=80, uv="own", closed=False)


def rot(e):
    return Matrix.Rotation(e[2], 4, "Z") @ Matrix.Rotation(e[1], 4, "Y") @ Matrix.Rotation(e[0], 4, "X")


def spline(P, closed, k=6):
    out = []
    n = len(P)
    for i in range(n if closed else n - 1):
        p0 = P[(i - 1) % n] if closed or i else P[0]
        p1, p2 = P[i], P[(i + 1) % n]
        p3 = P[(i + 2) % n] if closed or i + 2 < n else P[-1]
        for s in range(k):
            t = s / k
            out.append(0.5 * ((2 * p1) + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t**3))
    if not closed:
        out.append(P[-1])
    return out


def box_uv(bm, size):
    """uv by the face's main axis, in metres; the grain runs along the piece's longest side"""
    uv = bm.loops.layers.uv.get("UVMap") or bm.loops.layers.uv.new("UVMap")
    lo = [min(v.co[i] for v in bm.verts) for i in range(3)]
    hi = [max(v.co[i] for v in bm.verts) for i in range(3)]
    long = max(range(3), key=lambda i: hi[i] - lo[i])
    off = (lo[0] * 3.7 + lo[2] * 1.3) % 1
    for f in bm.faces:
        n = f.normal
        a = max(range(3), key=lambda i: abs(n[i]))
        axes = [i for i in range(3) if i != a]
        # v follows the grain
        u, v = (axes[1], axes[0]) if axes[0] == long else (axes[0], axes[1])
        for l in f.loops:
            c = l.vert.co
            l[uv].uv = (c[u] / size + off, c[v] / size + off)


def prop(name, at, turn=0.0, scale=1.0, parent=None, keep=None, ratio=1.0):
    """a Poly Haven prop, standing on `at`; `keep` filters its objects by name, `ratio` thins its mesh"""
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=f"{CACHE}/{name}/{name}.gltf")
    new = [o for o in bpy.data.objects if o not in before]
    root = bpy.data.objects.new(f"prop.{name}", None)
    bpy.context.scene.collection.objects.link(root)
    for o in new:
        if keep and o.type == "MESH" and not keep(o):
            bpy.data.objects.remove(o)
            continue
        if o.parent is None:
            o.parent = root
        if o.type == "MESH" and ratio < 1:
            m = o.modifiers.new("thin", "DECIMATE")
            m.ratio = ratio
    root.location = at
    root.rotation_euler = (0, 0, turn)
    root.scale = (scale,) * 3
    if parent:
        root.parent = parent
    return root
