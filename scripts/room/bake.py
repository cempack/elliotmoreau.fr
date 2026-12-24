"""python bake.py [size] [samples]: lights the room four ways and writes it for the page.

The page adds the four up itself, so every lamp is a switch and the day can
turn: `sky` (what comes in by the window), `flat` (the rest of the flat,
behind the visitor, and its window: the light that comes in there falls across
the wall with the name), `sun` (its bounce only: the page casts the direct light,
from where the sun really is), `lantern`, `shelf` (the bookcase
light and the mushroom lamp), `desk` and `letters`. Big surfaces get a shared
lightmap; small things carry their light on their corners.
"""
import json, math, os, sys, time
import bpy, bmesh
import numpy as np
from mathutils import Vector
import kit, room

SIZE = int((sys.argv[1:] or ["1024"])[0])
SAMPLES = int((sys.argv[2:] or ["24"])[0])
OUT = os.path.join(kit.CACHE, "bake")
os.makedirs(OUT, exist_ok=True)
GROUPS = ["sky", "flat", "sun", "lantern", "shelf", "desk", "letters"]
# parts that move or change: each stays its own node
LOOSE = ["disc", "arm", "earth", "post0", "post1", "post2", "screen", "letter", "lever", "guide", "keys", "carriage", "label", "lp0", "lp1", "lp2", "lp3", "amp", "dog", "dogsleep", "collar", "rug", "ball", "doghead", "earL", "earR", "eyeL", "eyeR", "lidL", "lidR", "tail", "curtain", "view", "lantern", "letters", "mushroom", "turntable", "keyboard", "mouse", "typewriter", "monitor"]
t0 = time.time()


def say(*a):
    print(f"[{time.time() - t0:6.1f}s]", *a, flush=True)


bpy.ops.wm.read_factory_settings(use_empty=True)
room.build("day")
S = bpy.context.scene
vl = bpy.context.view_layer
say("built")

# ── one mesh per part of the room and material ──
dg = bpy.context.evaluated_depsgraph_get()
parts = {}
for o in list(S.objects):
    if o.type != "MESH":
        continue
    node = "room"
    p = o
    while p:
        base = p.name.split(".")[0] if not p.name.startswith("prop.") else p.name
        if base in LOOSE:
            node = base
            break
        if p.name.startswith("prop."):
            node = p.name if node == "room" else node
        p = p.parent
    parts.setdefault(node, []).append(o)

pivots = {}
for name in LOOSE:
    e = S.objects.get(name)
    if e:
        pivots[name] = [list(r) for r in e.matrix_world]

flat = {}
for node, objs in parts.items():
    for o in objs:
        ev = o.evaluated_get(dg)
        me = bpy.data.meshes.new_from_object(ev, depsgraph=dg)
        me.transform(o.matrix_world)
        if o.matrix_world.determinant() < 0:
            me.flip_normals()
        if o.name.startswith("shell") and len(me.polygons) == 6:
            bm = bmesh.new()
            bm.from_mesh(me)
            out = [f for f in bm.faces if (lambda c: abs(c.x) > room.W2 + 0.02 or c.y < -room.D - 0.02 or c.z < -0.06 or c.z > room.H + 0.02)(f.calc_center_median())]
            bmesh.ops.delete(bm, geom=out, context="FACES")
            bm.to_mesh(me)
            bm.free()
        if not len(me.polygons):
            continue
        big = max((q.area for q in me.polygons), default=0) > 0.035 and len(me.polygons) < 6000
        glassy = o.name.startswith("glass")
        n = bpy.data.objects.new("b." + o.name, me)
        if "paint" not in me.color_attributes:
            at = me.color_attributes.new("paint", "FLOAT_COLOR", "POINT")
            at.data.foreach_set("color", np.ones(len(me.vertices) * 4, np.float32))
        n["node"], n["big"] = node, bool(big)
        if glassy:
            n["glass"] = True
        flat.setdefault((node, bool(big), glassy), []).append(n)
for o in list(S.objects):
    bpy.data.objects.remove(o)
for objs in flat.values():
    for n in objs:
        S.collection.objects.link(n)
say(sum(len(v) for v in flat.values()), "pieces,", sum(len(n.data.polygons) for v in flat.values() for n in v), "faces")


def choose(objs):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    vl.objects.active = objs[0]


joined = []
for (node, big, glassy), objs in flat.items():
    for o in objs:
        me = o.data
        # every piece speaks the same uv name before they become one
        if me.uv_layers:
            me.uv_layers[0].name = "UVMap"
            for k in range(len(me.uv_layers) - 1, 0, -1):
                me.uv_layers.remove(me.uv_layers[k])
        else:
            me.uv_layers.new(name="UVMap")
    choose(objs)
    if len(objs) > 1:
        bpy.ops.object.join()
    o = vl.objects.active
    o.name = f"{node}|{'map' if big else 'vert'}{'|glass' if glassy else ''}"
    o["node"], o["big"], o["glass"] = node, big, glassy
    joined.append(o)
say(len(joined), "meshes")

# ── the lightmap's own unwrap: islands sized by how much of them is seen ──
maps = [o for o in joined if o["big"] and not o["glass"] and o["node"] != "view"]
for o in maps:
    l = o.data.uv_layers.new(name="Light")
    o.data.uv_layers.active = l
choose(maps)
bpy.ops.object.mode_set(mode="EDIT")
bpy.ops.mesh.select_all(action="SELECT")
bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=0.0, area_weight=0.0, correct_aspect=False, scale_to_bounds=False)
say("unwrapped")
bpy.ops.uv.select_all(action="SELECT")
bpy.ops.uv.average_islands_scale()
bpy.ops.object.mode_set(mode="OBJECT")
# half the density behind the visitor and on the ceiling: scale whole faces' islands by position
cam = Vector((0.1, -7.5, 1.72))
for o in maps:
    me = o.data
    uv = me.uv_layers["Light"].data
    for f in me.polygons:
        far = f.center.y < -5.2 or f.center.z > 3.0 or (abs(f.center.x) > 3.02) or f.center.y > 0.3
        if far:
            for li in f.loop_indices:
                uv[li].uv = uv[li].uv * 0.4
        elif f.area > 1.5 and f.normal.y < -0.9 and f.center.x > 0.5 and f.center.y > -0.2:
            # the wall with the name: the shadows of the letters and the panes are drawn on it
            for li in f.loop_indices:
                uv[li].uv = uv[li].uv * 2.2
choose(maps)
bpy.ops.object.mode_set(mode="EDIT")
bpy.ops.mesh.select_all(action="SELECT")
bpy.ops.uv.select_all(action="SELECT")
bpy.ops.uv.pack_islands(udim_source="CLOSEST_UDIM", rotate=True, margin_method="FRACTION", margin=1.6 / SIZE, shape_method="AABB")
bpy.ops.object.mode_set(mode="OBJECT")
say("packed")

# metal has no diffuse of its own, so its baked light would come out black: bake it as paint, remember what it was
metal = {}
for m in bpy.data.materials:
    b = m.use_nodes and next((n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
    if b and not b.inputs["Metallic"].links:
        metal[m.name] = b.inputs["Metallic"].default_value
        b.inputs["Metallic"].default_value = 0

# ── the light ──
w = bpy.data.worlds.new("w")
S.world = w
w.use_nodes = True
bg = w.node_tree.nodes["Background"]


def light(kind, name, energy, colour, at=None, **kw):
    l = bpy.data.lights.new(name, kind)
    l.energy, l.color = energy, colour
    for k, v in kw.items():
        setattr(l, k, v)
    o = bpy.data.objects.new(name, l)
    if at:
        o.location = at
    S.collection.objects.link(o)
    return o


e, a = math.radians(36), math.radians(24)
sun = light("SUN", "sun", 26, (1, 0.9, 0.76), angle=0.012)
sun.rotation_euler = Vector((-math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), -math.sin(e))).to_track_quat("-Z", "Y").to_euler()
fill = light("AREA", "fill", 88, (1, 1, 1), (0, -8.2, 1.9), size=4.6)
fill.rotation_euler = (math.radians(82), 0, 0)
WARM = (1, 0.62, 0.32)
# the flat's own window, behind the visitor and to the left: nobody sees it, but its panes and the plant
# standing in it are drawn across the wall with the name, over the shelf and round the corner
side = light("SPOT", "side", 1750, (1, 0.93, 0.82), (-2.7, -3.4, 2.75), spot_size=0.62, spot_blend=0.02, shadow_soft_size=0.012)
panes = room.panes(side.location, Vector((1.95, 0, 2.0)))
lantern_l = light("POINT", "lantern", 58, WARM, (0.62, -2.3, 2.5), shadow_soft_size=0.19)


def aim(o, to):
    o.rotation_euler = (Vector(to) - o.location).to_track_quat("-Z", "Y").to_euler()
    return o


bulbs = [
    light("POINT", "mushroom", 24, WARM, (-2.805, -0.77, 1.235), shadow_soft_size=0.07),
    aim(light("SPOT", "map", 24, WARM, (2.72, -1.24, 2.3), shadow_soft_size=0.05, spot_size=1.7, spot_blend=0.8), (2.98, -1.3, 1.5)),
    aim(light("SPOT", "globe", 26, WARM, (1.95, -2.75, 2.45), shadow_soft_size=0.08, spot_size=0.62, spot_blend=0.9), (2.38, -2.0, 0.8)),
    aim(light("SPOT", "desk", 34, WARM, (1.62, -0.42, 1.38), shadow_soft_size=0.03, spot_size=1.9, spot_blend=0.7), (1.3, -0.5, 0.78)),
    aim(light("SPOT", "shelf", 55, WARM, (-2.27, -0.62, 2.84), shadow_soft_size=0.05, spot_size=1.6, spot_blend=0.8), (-2.27, -0.2, 1.5)),
    # the strip over the posts, tipped back onto the covers
    aim(light("AREA", "case", 10, WARM, (-2.27, -0.285, 1.885), shape="RECTANGLE", size=1.16, size_y=0.02), (-2.27, -0.19, 1.5)),
    # and a weaker one for the old machines below
    aim(light("AREA", "case2", 3.2, WARM, (-2.27, -0.3, 1.445), shape="RECTANGLE", size=0.7, size_y=0.02), (-2.27, -0.17, 1.15)),
]
view = [o for o in joined if o["node"] == "view"]
for o in view:
    o.hide_render = True
lantern = [o for o in joined if o["node"] == "lantern"]
name = [o for o in joined if o["node"] == "letters"]


aim(side, (1.95, 0, 2.0))
# the panes stand in the way of their own light only
whole = bpy.data.collections.new("whole")
for o in joined:
    whole.objects.link(o)
fill.light_linking.blocker_collection = whole


def emission(on):
    for m in ("washi", "lampglow", "lantern", "screen"):
        mt = bpy.data.materials.get(m)
        if mt:
            b = mt.node_tree.nodes["Principled BSDF"]
            b.inputs["Emission Strength"].default_value = on.get(m, 0)


def setup(g):
    bg.inputs[0].default_value = (0.66, 0.82, 1, 1)
    bg.inputs[1].default_value = 3.2 if g == "sky" else 0
    sun.hide_render = g != "sun"
    fill.hide_render = side.hide_render = panes.hide_render = g != "flat"
    lantern_l.hide_render = g != "lantern"
    for b in bulbs:
        b.hide_render = g != ("desk" if b.name == "desk" else "shelf")
    for o in lantern:
        o.visible_shadow = False
    # the name leaves no trace in the room's own light, so it can change without lighting everything again
    for o in name:
        for k in ("visible_diffuse", "visible_glossy", "visible_shadow", "visible_transmission"):
            setattr(o, k, g == "letters")
    emission({"letters": {"washi": 2.0}, "shelf": {"lampglow": 0.4}}.get(g, {}))


S.render.engine = "CYCLES"
C = S.cycles
C.use_adaptive_sampling = False
C.max_bounces = 8
C.diffuse_bounces = 6
C.sample_clamp_indirect = 8
C.caustics_reflective = C.caustics_refractive = False
S.render.bake.margin = 6
S.render.bake.use_pass_color = False

# the bake writes to the active image node of every material
img = bpy.data.images.new("light", SIZE, SIZE, float_buffer=True, alpha=False)
for m in bpy.data.materials:
    if not m.use_nodes:
        m.use_nodes = True
    n = m.node_tree.nodes.new("ShaderNodeTexImage")
    n.image = img
    n.select = True
    m.node_tree.nodes.active = n

verts = [o for o in joined if not o["big"] and not o["glass"] and o["node"] != "view"]
# Poupie moves about: the room is lit without them, they are lit with the room
dogs = [o for o in joined if o["node"] in ("dog", "dogsleep", "doghead", "collar", "tail", "earL", "earR", "eyeL", "eyeR")]
still = [o for o in verts if o not in dogs]
# the rug can leave the floor: the floor is lit as if it had
for o in joined:
    if o["node"] == "rug":
        for k in ("visible_diffuse", "visible_glossy", "visible_shadow", "visible_transmission"):
            setattr(o, k, False)


def there(on):
    for o in dogs:
        for k in ("visible_diffuse", "visible_glossy", "visible_shadow", "visible_transmission"):
            setattr(o, k, on)


which = os.environ.get("GROUPS", ",".join(GROUPS)).split(",")
for g in which:
    setup(g)
    S.render.bake.use_pass_direct = g != "sun"
    S.render.bake.use_pass_indirect = True
    there(False)
    for o in maps:
        o.data.uv_layers.active = o.data.uv_layers["Light"]
    # CORNERS=1 keeps the maps from last time: enough when only small things changed
    if not os.environ.get("CORNERS"):
        choose(maps)
        C.samples = SAMPLES
        S.render.bake.target = "IMAGE_TEXTURES"
        bpy.ops.object.bake(type="DIFFUSE", pass_filter={"INDIRECT"} | (set() if g == "sun" else {"DIRECT"}), margin=6, use_clear=True)
        px = np.empty(SIZE * SIZE * 4, np.float32)
        img.pixels.foreach_get(px)
        np.save(f"{OUT}/{g}.npy", px.reshape(SIZE, SIZE, 4)[::-1, :, :3].astype(np.float16))
        say(g, "map")
    for o in verts:
        at = o.data.color_attributes.get(g) or o.data.color_attributes.new(g, "FLOAT_COLOR", "POINT")
        o.data.color_attributes.active_color = at
    C.samples = max(16, SAMPLES * 2)
    S.render.bake.target = "VERTEX_COLORS"
    for some, on in ((still, False), (dogs, True)):
        there(on)
        choose(some)
        bpy.ops.object.bake(type="DIFFUSE", pass_filter={"INDIRECT"} | (set() if g == "sun" else {"DIRECT"}))
    say(g, "corners")

# ── what the page needs, as plain arrays ──
meshes = []
for o in joined:
    me = o.data
    me.calc_loop_triangles()
    nl = len(me.loops)
    co = np.empty(len(me.vertices) * 3, np.float32)
    me.vertices.foreach_get("co", co)
    vi = np.empty(nl, np.int32)
    me.loops.foreach_get("vertex_index", vi)
    no = np.empty(nl * 3, np.float32)
    me.corner_normals.foreach_get("vector", no)
    uv = np.empty(nl * 2, np.float32)
    me.uv_layers["UVMap"].data.foreach_get("uv", uv)
    lu = np.full(nl * 2, -1, np.float32)
    if o["big"] and "Light" in me.uv_layers:
        me.uv_layers["Light"].data.foreach_get("uv", lu)
        old = f"{OUT}/m{len(meshes)}.npz"
        if os.environ.get("CORNERS") and os.path.exists(old):
            # unwrapping isn't quite the same twice: stay on last time's maps
            was = np.load(old)["lu"].reshape(-1)
            assert len(was) == len(lu), f"{o['node']} changed: bake the maps too"
            lu = was
    vl_ = {}
    for g in GROUPS + ["paint"]:
        at = me.color_attributes.get(g)
        if at:
            c = np.empty(len(me.vertices) * 4, np.float32)
            at.data.foreach_get("color", c)
            vl_[g] = c.reshape(-1, 4)[:, :3]
    nt = len(me.loop_triangles)
    tl = np.empty(nt * 3, np.int32)
    me.loop_triangles.foreach_get("loops", tl)
    tm = np.empty(nt, np.int32)
    me.loop_triangles.foreach_get("material_index", tm)
    key = f"m{len(meshes)}"
    np.savez(f"{OUT}/{key}.npz", co=co.reshape(-1, 3), vi=vi, no=no.reshape(-1, 3), uv=uv.reshape(-1, 2), lu=lu.reshape(-1, 2), tl=tl.reshape(-1, 3), tm=tm, **{f"vl_{g}": v for g, v in vl_.items()})
    meshes.append({"key": key, "node": o["node"], "big": bool(o["big"]), "glass": bool(o["glass"]), "materials": [m.name if m else "" for m in me.materials]})

mats = {}
for m in bpy.data.materials:
    b = m.node_tree.nodes.get("Principled BSDF") if m.use_nodes else None
    if b is None:
        b = next((n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
    if not b:
        continue
    tex = {}

    def source(sock, seen=0):
        for l in sock.links:
            n = l.from_node
            if n.type == "TEX_IMAGE" and n.image and n.image != img:
                return bpy.path.abspath(n.image.filepath) or n.image.name
            for i in n.inputs:
                r = source(i, seen + 1) if seen < 6 else None
                if r:
                    return r
        return None

    for k, s in (("map", "Base Color"), ("normal", "Normal"), ("rough", "Roughness"), ("alpha", "Alpha")):
        r = source(b.inputs[s])
        if r:
            tex[k] = r
    mats[m.name] = {"color": list(b.inputs["Base Color"].default_value)[:3], "rough": b.inputs["Roughness"].default_value, "metal": metal.get(m.name, b.inputs["Metallic"].default_value), "tex": tex, "kit": m.name in kit.MATERIALS, "blend": m.name in kit.MATERIALS and kit.MATERIALS[m.name][5]}
json.dump({"size": SIZE, "meshes": meshes, "materials": mats, "pivots": pivots, "groups": which}, open(f"{OUT}/room.json", "w"), indent=1)
say("written")
