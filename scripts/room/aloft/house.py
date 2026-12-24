"""
Elliot's house, as it sticks out of the clouds on a wrong address.

    python house.py out.png [samples]        (Blender's own Python: pip package bpy)

A Toulouse house: thin pink bricks, pale stone round tall windows, blue
shutters, a roof of round tiles. One window is lit. The sun is where
clouds.py has it: low, on the left. Prints where the lit window is on the
picture (0 to 1), for scene.ts.
"""

import math
import random
import sys

import bpy
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Euler, Vector

out, samples = sys.argv[1], int((sys.argv[2:] or ["48"])[0])
bpy.ops.wm.read_factory_settings(use_empty=True)
s = bpy.context.scene
rnd = random.Random(3)


def paint(name, c, rough=0.85, glow=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*c, 1)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Emission Color"].default_value = (*c, 1)
    b.inputs["Emission Strength"].default_value = glow
    return m


def bricks():
    m = paint("bricks", (0.5, 0.2, 0.13), 0.9)
    t = m.node_tree
    n, link = t.nodes, t.links
    b = n["Principled BSDF"]
    at = n.new("ShaderNodeTexCoord")
    # flat on every wall: along it, and up
    split = n.new("ShaderNodeSeparateXYZ")
    link.new(at.outputs["Object"], split.inputs[0])
    along = n.new("ShaderNodeMath")
    link.new(split.outputs[0], along.inputs[0])
    link.new(split.outputs[1], along.inputs[1])
    join = n.new("ShaderNodeCombineXYZ")
    link.new(along.outputs[0], join.inputs[0])
    link.new(split.outputs[2], join.inputs[1])
    tex = n.new("ShaderNodeTexBrick")
    tex.inputs["Color1"].default_value = (0.60, 0.225, 0.135, 1)
    tex.inputs["Color2"].default_value = (0.40, 0.125, 0.085, 1)
    tex.inputs["Mortar"].default_value = (0.62, 0.42, 0.33, 1)
    tex.inputs["Scale"].default_value = 1
    tex.inputs["Brick Width"].default_value = 0.34
    tex.inputs["Row Height"].default_value = 0.085
    tex.inputs["Mortar Size"].default_value = 0.011
    link.new(join.outputs[0], tex.inputs["Vector"])
    # old: darker and paler in places
    age = n.new("ShaderNodeTexNoise")
    age.inputs["Scale"].default_value = 0.9
    age.inputs["Detail"].default_value = 6
    link.new(at.outputs["Object"], age.inputs["Vector"])
    ramp = n.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position, ramp.color_ramp.elements[0].color = 0.32, (0.66, 0.6, 0.62, 1)
    ramp.color_ramp.elements[1].position, ramp.color_ramp.elements[1].color = 0.68, (1.22, 1.16, 1.08, 1)
    link.new(age.outputs["Fac"], ramp.inputs[0])
    mix = n.new("ShaderNodeMix")
    mix.data_type, mix.blend_type = "RGBA", "MULTIPLY"
    mix.inputs["Factor"].default_value = 1
    link.new(tex.outputs["Color"], mix.inputs["A"])
    link.new(ramp.outputs[0], mix.inputs["B"])
    link.new(mix.outputs["Result"], b.inputs["Base Color"])
    bump = n.new("ShaderNodeBump")
    bump.inputs["Distance"].default_value = 0.02
    bump.inputs["Strength"].default_value = 0.7
    bump.invert = True
    link.new(tex.outputs["Fac"], bump.inputs["Height"])
    link.new(bump.outputs[0], b.inputs["Normal"])
    return m


BRICK = bricks()
STONE = paint("stone", (0.80, 0.62, 0.50))
BLUE = paint("shutter", (0.22, 0.40, 0.58), 0.6)
IRON = paint("iron", (0.03, 0.035, 0.07), 0.5)
WHITE = paint("frame", (0.82, 0.78, 0.74), 0.5)
DARK = paint("glass", (0.03, 0.05, 0.12), 0.08)
TILE = [paint(f"tile{i}", c, 0.8) for i, c in enumerate([(0.56, 0.20, 0.10), (0.66, 0.27, 0.14), (0.46, 0.15, 0.09), (0.70, 0.36, 0.20)])]
LEAF = paint("leaf", (0.07, 0.20, 0.06))
FLOWER = paint("flower", (0.85, 0.05, 0.08), 0.6)
ROOM = paint("room", (1.0, 0.34, 0.06), 1, 1.5)
LAMP = paint("lamp", (1.0, 0.62, 0.25), 1, 4)
CLOTH = paint("cloth", (1.0, 0.36, 0.09), 1, 0.7)


# everything of one paint is one mesh: thousands of tiles and slats, no time lost
heaps = {}


def add(m, verts, faces, smooth=False):
    v, f = heaps.setdefault((m.name, smooth), ([], []))
    n = len(v)
    v.extend(tuple(p) for p in verts)
    f.extend(tuple(i + n for i in q) for q in faces)


CORNERS = [(x, y, z) for x in (-0.5, 0.5) for y in (-0.5, 0.5) for z in (-0.5, 0.5)]
SIDES = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]


def box(m, x, y, z, a, b, c, tilt=0.0, roll=0.0):
    """tilt: about the wall's own line; roll: in the plane of the wall"""
    turn = Euler((tilt, roll, 0)).to_matrix()
    add(m, [turn @ Vector((p[0] * a, p[1] * b, p[2] * c)) + Vector((x, y, z)) for p in CORNERS], SIDES)


def rod(m, a, b, r, end=None, n=10):
    a, b = Vector(a), Vector(b)
    q = (b - a).to_track_quat("Z", "Y")
    ring = [(math.cos(i / n * math.tau), math.sin(i / n * math.tau)) for i in range(n)]
    e = r if end is None else end
    verts = [a + q @ Vector((c * r, k * r, 0)) for c, k in ring] + [b + q @ Vector((c * e, k * e, 0)) for c, k in ring]
    add(m, verts, [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)], True)
    add(m, verts, [tuple(range(n))[::-1], tuple(range(n, 2 * n))])


def ball(m, p, r, n=7):
    verts = [Vector(p) + r * Vector((math.sin(j / n * math.pi) * math.cos(i / (2 * n) * math.tau), math.sin(j / n * math.pi) * math.sin(i / (2 * n) * math.tau), math.cos(j / n * math.pi))) for j in range(n + 1) for i in range(2 * n)]
    k = 2 * n
    add(m, verts, [(j * k + i, j * k + (i + 1) % k, (j + 1) * k + (i + 1) % k, (j + 1) * k + i) for j in range(n) for i in range(k)], True)


W, D, TOP, FOOT = 5.4, 4.2, 3.2, -5.0
F = -D / 2
WINDOWS = [(x, z) for z in (1.75, -0.55, -2.9) for x in (-1.72, 0, 1.72)]
LIT = (-1.72, 1.75)
w, h = 0.84, 1.46

# the walls, with holes where the windows are
T = 0.5
box(BRICK, 0, T / 2, (TOP + FOOT) / 2, W, D - T, TOP - FOOT)
xs = sorted({-W / 2, W / 2, *(x + k * w / 2 for x, _ in WINDOWS for k in (-1, 1))})
zs = sorted({FOOT, TOP, *(z + k * h / 2 for _, z in WINDOWS for k in (-1, 1))})
for x0, x1 in zip(xs, xs[1:]):
    for z0, z1 in zip(zs, zs[1:]):
        if not any(abs((x0 + x1) / 2 - x) < w / 2 and abs((z0 + z1) / 2 - z) < h / 2 for x, z in WINDOWS):
            box(BRICK, (x0 + x1) / 2, F + T / 2, (z0 + z1) / 2, x1 - x0, T, z1 - z0)
SIDE = [(y, z) for z in (1.75, -0.55, -2.9) for y in (-0.9, 0.9)]

for x, z in WINDOWS:
    on = (x, z) == LIT
    deep = F + 0.20
    if on:
        box(ROOM, x, F + 0.44, z, w, 0.02, h)
        # what can be made out of the room: a paper lantern, a curtain on each side
        ball(LAMP, (x + 0.06, F + 0.34, z + 0.36), 0.13)
        for k in (-1, 1):
            for i in range(4):
                rod(CLOTH, (x + k * (0.40 - i * 0.045), F + 0.27, z + h / 2), (x + k * (0.41 - i * 0.026), F + 0.27, z - h / 2), 0.026)
        lamp = bpy.data.objects.new("lamp", bpy.data.lights.new("lamp", "AREA"))
        lamp.data.energy, lamp.data.color, lamp.data.size = 26, (1, 0.5, 0.18), 0.7
        lamp.location, lamp.rotation_euler = (x, F - 0.02, z), (math.radians(90 - 12), 0, 0)
        s.collection.objects.link(lamp)
    else:
        box(DARK, x, deep + 0.03, z, w, 0.02, h)
        # curtains behind some of the others
        if rnd.random() < 0.6:
            box(WHITE, x + rnd.choice((-1, 1)) * 0.27, deep + 0.015, z, 0.24, 0.012, h)
    # a tall window in two leaves
    for a, b, c, d in ((0, h / 2 - 0.03, w, 0.06), (0, -h / 2 + 0.04, w, 0.08), (-w / 2 + 0.03, 0, 0.06, h), (w / 2 - 0.03, 0, 0.06, h), (0, 0, 0.07, h)):
        box(WHITE, x + a, deep - 0.01, z + b, c, 0.05, d)
    for a in (-0.21, 0.21):
        for b in (-0.18, 0.24):
            box(WHITE, x + a, deep - 0.005, z + b, 0.36, 0.035, 0.028)
    # stone around it, a brick arch with its key above
    box(STONE, x, F - 0.03, z - h / 2 - 0.06, w + 0.34, 0.24, 0.10)
    for k in (-1, 1):
        for i in range(6):
            long = i % 2
            box(STONE, x + k * (w / 2 + 0.06 + long * 0.03), F - 0.012, z - h / 2 + 0.12 + i * 0.245, 0.12 + long * 0.06, 0.07, 0.235)
    for i in range(-3, 4):
        box(STONE, x + i * 0.155, F - 0.02, z + h / 2 + 0.13 - abs(i) * 0.012, 0.14, 0.09, 0.26 + (0.08 if i == 0 else 0), roll=i * 0.075)
    # shutters, folded back on the wall
    for k in (-1, 1):
        X = x + k * (w / 2 + 0.31)
        box(BLUE, X, F - 0.05, z, 0.36, 0.045, h + 0.04)
        for i in range(13):
            box(BLUE, X, F - 0.078, z - h / 2 + 0.12 + i * 0.103, 0.27, 0.02, 0.07, tilt=0.5)
    # an iron balcony
    y = F - 0.26
    box(IRON, x, y, z - 0.18, w + 0.24, 0.035, 0.035)
    box(IRON, x, y, z - 0.66, w + 0.24, 0.025, 0.025)
    for k in (-1, 1):
        box(IRON, x + k * (w / 2 + 0.11), (y + F) / 2, z - 0.18, 0.025, 0.26, 0.03)
    for i in range(12):
        X = x - w / 2 - 0.09 + i * (w + 0.18) / 11
        box(IRON, X, y, z - 0.42, 0.016, 0.016, 0.48)
        if i % 2:
            ring = [(X + 0.045 + 0.042 * math.cos(a / 8 * math.tau), y, z - 0.34 + 0.042 * math.sin(a / 8 * math.tau)) for a in range(9)]
            for p, q in zip(ring, ring[1:]):
                rod(IRON, p, q, 0.008, n=5)
    if on or rnd.random() < 0.35:
        box(TILE[0], x, y - 0.06, z - 0.62, w, 0.16, 0.14)
        for i in range(70):
            p = (x + rnd.uniform(-0.42, 0.42), y - 0.07 + rnd.gauss(0, 0.05), z - 0.50 + abs(rnd.gauss(0, 0.09)))
            ball(FLOWER if rnd.random() < 0.42 else LEAF, p, rnd.uniform(0.02, 0.045), 3)

# the sides, seen at an angle
for y, z in SIDE:
    for k in (-1, 1):
        box(DARK, k * (W / 2 + 0.004), y, z, 0.02, 0.7, 1.3)
        box(STONE, k * (W / 2 + 0.02), y, z - 0.72, 0.16, 0.95, 0.09)
        box(STONE, k * (W / 2 + 0.02), y, z + 0.74, 0.08, 0.9, 0.16)
        box(BLUE, k * (W / 2 + 0.04), y - 0.17, z, 0.05, 0.33, 1.3)
        box(BLUE, k * (W / 2 + 0.04), y + 0.17, z, 0.05, 0.33, 1.3)

# courses of stone between the floors, a cornice of set bricks under the roof
for z in (0.55, -1.78, -4.1):
    box(STONE, 0, 0, z, W + 0.10, D + 0.10, 0.10)
box(STONE, 0, 0, TOP - 0.26, W + 0.14, D + 0.14, 0.08)
for i in range(38):
    x = -W / 2 + 0.07 + i * (W - 0.14) / 37
    box(TILE[1], x, F - 0.08, TOP - 0.13, 0.075, 0.2, 0.15)
for i in range(30):
    y = -D / 2 + 0.07 + i * (D - 0.14) / 29
    for k in (-1, 1):
        box(TILE[1], k * (W / 2 + 0.08), y, TOP - 0.13, 0.2, 0.075, 0.15)
box(STONE, 0, 0, TOP, W + 0.42, D + 0.42, 0.10)

# a low roof of round tiles, row over row
E = 0.44
RIDGE = 1.25
hx, hy = W / 2 + E, D / 2 + E
flat = hx - hy


def slope(along, reach, turn):
    """one side of the roof: tiles from the eaves up to the ridge"""
    rows, pitch = 17, 0.165
    c, sn = math.cos(turn), math.sin(turn)
    for i in range(int(-along / pitch), int(along / pitch) + 1):
        a = i * pitch
        for j in range(rows):
            k0, k1 = j / rows, (j + 1.22) / rows
            if abs(a) > along - (k0 + k1) / 2 * hy + 0.05:
                continue
            p = []
            for k in (k0, min(1, k1)):
                x, y, z = a, -reach * (1 - k), TOP + 0.10 + RIDGE * k + (0.03 if k == k0 else 0)
                p.append((x * c - y * sn, x * sn + y * c, z))
            rod(rnd.choice(TILE), p[0], p[1], 0.082, 0.064)


slope(hx, hy, 0)
slope(hx, hy, math.pi)
for turn in (math.pi / 2, -math.pi / 2):
    rows, pitch = 17, 0.165
    for i in range(int(-hy / pitch), int(hy / pitch) + 1):
        a = i * pitch
        for j in range(rows):
            k0, k1 = j / rows, min(1, (j + 1.22) / rows)
            if abs(a) > hy * (1 - (k0 + k1) / 2) + 0.05:
                continue
            q = 1 if turn > 0 else -1
            rod(rnd.choice(TILE), (q * (hx - hy * k0), a, TOP + 0.13 + RIDGE * k0), (q * (hx - hy * k1), a, TOP + 0.10 + RIDGE * k1), 0.082, 0.064)
box(TILE[2], 0, 0, TOP + 0.62, 2 * flat, 0.5, 1.2)
for sx in (-1, 1):
    for sy in (-1, 1):
        for i in range(14):
            a, b = i / 14, (i + 1.2) / 14
            rod(TILE[i % 4], (sx * (hx - hy * a), sy * hy * (1 - a), TOP + 0.17 + RIDGE * a), (sx * (hx - hy * min(1, b)), sy * hy * (1 - min(1, b)), TOP + 0.15 + RIDGE * min(1, b)), 0.10, 0.08)
for i in range(8):
    rod(TILE[i % 4], (-flat + i * flat / 4, 0, TOP + 0.17 + RIDGE), (-flat + (i + 1.2) * flat / 4, 0, TOP + 0.17 + RIDGE), 0.105, 0.09)
# chimney
box(BRICK, 1.25, 0.2, TOP + 1.25, 0.62, 0.5, 1.5)
box(STONE, 1.25, 0.2, TOP + 2.02, 0.76, 0.64, 0.10)
for x in (1.10, 1.40):
    rod(TILE[1], (x, 0.2, TOP + 2.05), (x, 0.2, TOP + 2.36), 0.10, 0.075)

for (name, smooth), (verts, faces) in heaps.items():
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    me.materials.append(bpy.data.materials[name])
    me.shade_smooth() if smooth else me.shade_flat()
    s.collection.objects.link(bpy.data.objects.new(name, me))

# everything turned a little towards the one who is coming
turn = bpy.data.objects.new("house", None)
s.collection.objects.link(turn)
for o in list(s.collection.objects):
    if o is not turn and not o.parent:
        o.parent = turn
turn.rotation_euler.z = math.radians(-24)

cam = bpy.data.objects.new("c", bpy.data.cameras.new("c"))
s.collection.objects.link(cam)
cam.location = (0, -34, 1.2)
cam.rotation_euler = (Vector((-0.12, 0, 0.75)) - cam.location).to_track_quat("-Z", "Y").to_euler()
cam.data.sensor_fit, cam.data.angle = "VERTICAL", math.radians(18.4)
s.camera = cam

world = bpy.data.worlds.new("w")
s.world = world
world.use_nodes = True
world.node_tree.nodes["Background"].inputs[0].default_value = (0.52, 0.38, 0.80, 1)
world.node_tree.nodes["Background"].inputs[1].default_value = 0.62
sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
sun.data.energy, sun.data.color, sun.data.angle = 4.0, (1, 0.55, 0.30), 0.03
sun.rotation_euler = Vector((0.86, 0.42, -0.30)).to_track_quat("-Z", "Y").to_euler()
s.collection.objects.link(sun)

s.render.engine = "CYCLES"
s.cycles.samples, s.cycles.use_denoising = samples, True
s.cycles.max_bounces = 5
s.render.film_transparent = True
s.render.resolution_x, s.render.resolution_y = 840, 1120
s.view_settings.view_transform = "AgX"
s.view_settings.look = "AgX - Medium High Contrast"
s.view_settings.exposure = 0.25
s.render.image_settings.file_format, s.render.image_settings.color_mode = "PNG", "RGBA"
s.render.filepath = out
bpy.context.view_layer.update()
p = world_to_camera_view(s, cam, turn.matrix_world @ Vector((LIT[0], F, LIT[1])))
print("lit window at", round(p.x, 4), round(1 - p.y, 4))
bpy.ops.render.render(write_still=True)
