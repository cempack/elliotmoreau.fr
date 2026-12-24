"""python projector.py [size] [samples]: the slide projector of Projects and the low table it stands on.

They are only ever seen from the visitor's place and in the dark, so their light is baked as it looks from
there, shine included, into one picture. Writes public/room/projector.bin and projector.webp. The slides, the
beam and the screen are the page's (src/components/apps/work/projector/).
"""
import gzip, json, math, os, sys
import bpy
import bmesh
import numpy as np
from mathutils import Vector
from PIL import Image

os.chdir(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.getcwd())
import kit
from kit import Thing

SIZE, SAMPLES = [int(v) for v in (sys.argv[1:3] + ["1024", "160"][len(sys.argv[1:3]):])]
OUT = "../../public/room/"
bpy.ops.wm.read_factory_settings(use_empty=True)
S = bpy.context.scene

# where things stand, in the room's metres (layout.ts has the same numbers)
MACHINE = (0.24, -4.40)
LIGHTS = (1.12, -4.45, 1.18, 0.46)
TOP = 0.434


def stuff(name, c, rough, metal=0.0, coat=0.0, glow=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = kit.srgb(c)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    b.inputs["Coat Weight"].default_value = coat
    if glow:
        b.inputs["Emission Color"].default_value = kit.srgb(c)
        b.inputs["Emission Strength"].default_value = glow
    return m


brass = stuff("rbrass", "#c99544", 0.24, 1)
cream = stuff("shell", "#ddd3bd", 0.35, 0, 0.4)
dark = stuff("dark", "#1b1a1f", 0.42, 0.2)
alu = stuff("alu", "#b9b8b4", 0.3, 1)
paper = stuff("mount", "#efe7d6", 0.75)
red = stuff("signal", "#e0402a", 0.4, 0, 0.4)

# the table
T = Thing("table", (0.82, -4.42, 0))
T.box(0, 0, 0.40, 1.98, 0.62, 0.034, "walnut", bevel=0.012, seg=3)
for sx in (-1, 1):
    for sy in (-1, 1):
        T.rod((sx * 0.86, sy * 0.22, 0.4), (sx * 0.92, sy * 0.255, 0), 0.015, "walnut", 12)
        T.cyl(sx * 0.92, sy * 0.255, 0, 0.017, 0.05, brass, 14)

# the machine
P = Thing("machine", (*MACHINE, TOP))
P.box(0, 0, 0.014, 0.30, 0.30, 0.085, cream, bevel=0.02, seg=4)
P.box(0, 0, 0.098, 0.292, 0.292, 0.012, dark, bevel=0.004)
for sx in (-1, 1):
    for sy in (-1, 1):
        P.cyl(sx * 0.11, sy * 0.11, 0, 0.014, 0.016, dark, 14)
P.lathe(0, 0.148, 0.058, [(0, 0), (0.044, 0), (0.044, 0.012), (0.036, 0.016), (0.036, 0.075), (0.040, 0.078), (0.040, 0.098), (0.033, 0.100), (0.031, 0.094), (0, 0.094)], dark, 40, turn=(-math.pi / 2, 0, 0))
P.lathe(0, 0.148, 0.058, [(0.0371, 0.034), (0.0378, 0.036), (0.0378, 0.044), (0.0371, 0.046)], brass, 40, turn=(-math.pi / 2, 0, 0))
P.box(0.1, -0.152, 0.05, 0.05, 0.006, 0.014, dark, bevel=0.002)
P.cyl(-0.09, -0.150, 0.057, 0.013, 0.009, red, 24, turn=(math.pi / 2, 0, 0))
for i in range(9):
    P.box(-0.03 + i * 0.008, -0.1515, 0.034, 0.003, 0.004, 0.044, dark, bevel=0)

# its tray, with a slide in every slot: turned by one, it looks the same again
R = Thing("tray", (*MACHINE, TOP + 0.11))
R.cyl(0, 0, 0, 0.142, 0.012, dark, 66, bevel=0.003)
R.lathe(0, 0, 0.012, [(0.146, 0), (0.146, 0.034), (0.142, 0.036), (0.142, 0.004), (0.0, 0.004)], cream, 66)
R.lathe(0, 0, 0.012, [(0.05, 0), (0.05, 0.042), (0.046, 0.046), (0.03, 0.046), (0.027, 0.040), (0, 0.040)], alu, 44)
SLOTS = 44
for i in range(SLOTS):
    q = i * math.tau / SLOTS
    c = R.child("tray", (math.cos(q) * 0.098, math.sin(q) * 0.098, 0.018), (0, 0, q))
    c.box(0, 0, 0, 0.05, 0.0024, 0.05, paper, bevel=0)

# the light table
x, y, w, d = LIGHTS
L = Thing("lights", (x, y, TOP))
L.box(0, 0, 0, w, d, 0.03, alu, bevel=0.007, seg=3)

groups = {}
for o in list(bpy.data.objects):
    if o.type == "MESH":
        n = o.name.split(".")[0]
        groups.setdefault("tray" if n == "tray" else "still", []).append(o)

# what lights them: the panel, the lamp inside, a blue dusk from the window, two soft warm lamps
milk = Thing("milk", (x, y, TOP))
milk.box(0, 0, 0.0302, w - 0.03, d - 0.03, 0.002, stuff("panel", "#fff1dc", 0.5, 0, 0, 1.6), bevel=0)
B = Thing("bulb", (*MACHINE, TOP))
B.ball(0, 0.247, 0.058, 0.026, stuff("lamp", "#fff6e6", 0.5, 0, 0, 22))
F = Thing("ground", (0, 0, 0))
F.box(0.2, -4, -0.02, 6, 8, 0.02, stuff("floor", "#26397d", 0.6), bevel=0)


def lamp(kind, at, to, k, c, **kw):
    o = bpy.data.objects.new("l", bpy.data.lights.new("l", kind))
    o.data.energy, o.data.color = k, c
    for a, v in kw.items():
        setattr(o.data, a, v)
    o.location = at
    o.rotation_euler = (Vector(to) - Vector(at)).to_track_quat("-Z", "Y").to_euler()
    S.collection.objects.link(o)


lamp("SPOT", (1.0, -4.0, 1.9), (0.8, -4.5, 0.4), 11, (1, 0.8, 0.58), spot_size=1.1, spot_blend=0.9, shadow_soft_size=0.05)
lamp("SPOT", (-0.7, -5.1, 1.5), (0.24, -4.4, 0.5), 13, (0.72, 0.8, 1), spot_size=0.8, spot_blend=0.9, shadow_soft_size=0.12)
# the screen, up there and bright
lamp("AREA", (-0.12, -0.95, 1.6), (0.6, -4.4, 0.45), 14, (0.8, 0.84, 1), shape="RECTANGLE", size=2.8, size_y=1.5)
w_ = bpy.data.worlds.new("w")
S.world = w_
w_.use_nodes = True
w_.node_tree.nodes["Background"].inputs[0].default_value = (0.05, 0.08, 0.3, 1)
w_.node_tree.nodes["Background"].inputs[1].default_value = 0.22

cam = bpy.data.cameras.new("c")
eye = bpy.data.objects.new("c", cam)
eye.location = (1.0, -7.0, 1.98)
eye.rotation_euler = (Vector((0.06, -1.5, 0.8)) - eye.location).to_track_quat("-Z", "Y").to_euler()
S.collection.objects.link(eye)
S.camera = eye

parts = {}
for n, objs in groups.items():
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.make_single_user(object=True, obdata=True)
    bpy.ops.object.parent_clear(type="CLEAR_KEEP_TRANSFORM")
    bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    m = o.modifiers.new("t", "TRIANGULATE")
    bpy.ops.object.modifier_apply(modifier=m.name)
    parts[n] = o
# what nobody can see from there takes no room in the picture
for o in parts.values():
    bm = bmesh.new()
    bm.from_mesh(o.data)
    hidden = [f for f in bm.faces if f.normal.dot((Vector((0.6, -7.0, 1.9)) - f.calc_center_median()).normalized()) < -0.12]
    bmesh.ops.delete(bm, geom=hidden, context="FACES")
    bm.to_mesh(o.data)
    bm.free()
bpy.ops.object.select_all(action="DESELECT")
for o in parts.values():
    o.data.uv_layers.new(name="bake")
    o.data.uv_layers.active = o.data.uv_layers["bake"]
    o.select_set(True)
bpy.context.view_layer.objects.active = parts["still"]
bpy.ops.object.mode_set(mode="EDIT")
bpy.ops.mesh.select_all(action="SELECT")
bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=0.002)
# what is seen closest gets the most room: the slides in the tray are small and all alike
bpy.ops.uv.pack_islands(margin=0.002)
bpy.ops.object.mode_set(mode="OBJECT")

img = bpy.data.images.new("bake", SIZE, SIZE, float_buffer=True)
done = set()
for o in parts.values():
    for m in o.data.materials:
        if m.name in done:
            continue
        done.add(m.name)
        t = m.node_tree.nodes.new("ShaderNodeTexImage")
        t.image = img
        m.node_tree.nodes.active = t
        # the wood keeps the grain it had: only the bake reads the new coordinates
        u = m.node_tree.nodes.new("ShaderNodeUVMap")
        u.uv_map = "bake"
        m.node_tree.links.new(u.outputs[0], t.inputs[0])
        old = next((l.name for l in o.data.uv_layers if l.name != "bake"), None)
        for q in list(m.node_tree.nodes):
            if q.type == "TEX_IMAGE" and q != t and not q.inputs[0].links and old:
                v = m.node_tree.nodes.new("ShaderNodeUVMap")
                v.uv_map = old
                m.node_tree.links.new(v.outputs[0], q.inputs[0])
S.render.engine = "CYCLES"
S.cycles.samples = SAMPLES
S.cycles.use_denoising = False
S.render.bake.view_from = "ACTIVE_CAMERA"
S.render.bake.margin = 5
bpy.ops.object.bake(type="COMBINED", margin=5)
px = np.array(img.pixels[:], dtype=np.float32).reshape(SIZE, SIZE, 4)[::-1, :, :3]
print("bright", float(np.percentile(px, 99)), float(px.max()))
# a soft shoulder: the highlights on the metal stay highlights
px = np.where(px > 0.7, 0.7 + 0.3 * (1 - np.exp(-(px - 0.7) / 0.6)), px)
srgb = np.where(px <= 0.0031308, px * 12.92, 1.055 * np.maximum(px, 1e-6) ** (1 / 2.4) - 0.055)
Image.fromarray((np.clip(srgb, 0, 1) * 255).astype(np.uint8)).save(OUT + "projector.webp", quality=86, method=6)

head, blob = [], b""
for n, o in parts.items():
    me = o.data
    uv = me.uv_layers["bake"].data
    seen, P_, U_, I = {}, [], [], []
    for lp in me.loops:
        c = me.vertices[lp.vertex_index].co
        q = uv[lp.index].uv
        k = (lp.vertex_index, round(q.x, 5), round(q.y, 5))
        if k not in seen:
            seen[k] = len(P_)
            P_.append((c.x, c.z, -c.y))
            U_.append((q.x, q.y))
        I.append(seen[k])
    p = np.array(P_, np.float32)
    lo, span = p.min(0), np.ptp(p, 0)
    a = np.round((p - lo) / span * 65535).astype("<u2")
    b = np.round(np.clip(np.array(U_), 0, 1) * 65535).astype("<u2")
    i = np.array(I, "<u2" if len(P_) < 65536 else "<u4")
    assert i.dtype == np.dtype("<u2"), "too many corners for 16 bits"
    head.append({"name": n, "verts": len(P_), "count": len(I), "lo": lo.tolist(), "span": span.tolist()})
    blob += a.tobytes() + b.tobytes() + i.tobytes()
h = json.dumps(head).encode()
h += b" " * (-(4 + len(h)) % 4)
data = gzip.compress(len(h).to_bytes(4, "little") + h + blob, 9, mtime=0)
open(OUT + "projector.bin", "wb").write(data)
print([(q["name"], q["verts"]) for q in head], len(data) // 1024, "KB", os.path.getsize(OUT + "projector.webp") // 1024, "KB")
