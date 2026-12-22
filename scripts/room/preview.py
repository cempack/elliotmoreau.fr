"""python preview.py out.png [day|dusk|night] [width] [height] [samples] [shot]"""
import math, sys, time
import bpy
from mathutils import Vector, Euler
import room

out, sky = sys.argv[1], (sys.argv[2:] or ["day"])[0]
W, H, N = [int(v) for v in (sys.argv[3:6] + ["960", "600", "24"][len(sys.argv[3:6]):])]
shot = (sys.argv[6:] or ["home"])[0]
SHOTS = {
    "home": ((0.1, -7.5, 1.66), (0.02, 0, 1.33), 37),
    "tall": ((-0.1, -7.6, 1.7), (-0.1, 0, 1.4), 46),
    "desk": ((1.75, -2.2, 1.35), (1.75, -0.3, 1.18), 45),
    "library": ((-2.2, -2.2, 1.5), (-2.25, 0, 1.45), 45),
    "blog": ((-1.95, -1.75, 1.62), (-1.95, -0.2, 1.56), 42),
    "now": ((-1.2, -1.38, 1.12), (-2.5, -1.38, 0.912), 33),
    "records": ((-1.15, -1.75, 1.4), (-2.9, -1.62, 0.92), 48),
    "globe": ((1.5, -4.0, 1.35), (2.45, -2.0, 0.78), 34),
    "floor": ((0.3, -4.1, 1.1), (0.35, -2.5, 0.12), 40),
    "dog": ((0.2, -5.6, 1.2), (0.3, -2.6, 0.26), 25),
    "sheet": ((1.02, -1.62, 1.78), (1.127, -0.5, 1.045), 36),
    "type": ((1.0, -1.5, 1.45), (1.14, -0.4, 0.98), 36),
}
bpy.ops.wm.read_factory_settings(use_empty=True)
t0 = time.time()
room.build({"dusk": "sunset"}.get(sky, sky))
print("built", round(time.time() - t0, 1), "s,", len(bpy.data.objects), "objects,", sum(len(o.data.polygons) for o in bpy.data.objects if o.type == "MESH"), "faces")
s = bpy.context.scene
cam = bpy.data.cameras.new("c")
co = bpy.data.objects.new("c", cam)
s.collection.objects.link(co)
eye, look, fov = SHOTS[shot]
co.location = eye
co.rotation_euler = (Vector(look) - Vector(eye)).to_track_quat("-Z", "Y").to_euler()
cam.sensor_fit = "VERTICAL"
cam.angle = math.radians(fov)
cam.clip_end = 60
s.camera = co

w = bpy.data.worlds.new("w")
s.world = w
w.use_nodes = True
bg = w.node_tree.nodes["Background"]
sky_c, sky_k, sun_c, sun_k, elev, az, lamps = {
    "day": ((0.62, 0.79, 1.0), 3.2, (1.0, 0.86, 0.66), 26, 36, 24, 0.12),
    "dusk": ((0.85, 0.5, 0.6), 1.1, (1.0, 0.45, 0.2), 9, 11, 20, 0.7),
    "night": ((0.12, 0.22, 0.62), 1.1, (0.45, 0.62, 1.0), 1.8, 36, -12, 1.0),
}[sky]
bg.inputs[0].default_value = (*sky_c, 1)
bg.inputs[1].default_value = sky_k
sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
sun.data.energy = sun_k
sun.data.color = sun_c
sun.data.angle = 0.012
# it comes in from the river side, high, a little from the right
e, a = math.radians(elev), math.radians(az)
d = Vector((-math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), -math.sin(e)))
sun.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()
s.collection.objects.link(sun)


def lamp(x, y, z, k, c=(1, 0.62, 0.32), r=0.05):
    o = bpy.data.objects.new("lamp", bpy.data.lights.new("lamp", "POINT"))
    o.data.energy = k * lamps
    o.data.color = c
    o.data.shadow_soft_size = r
    o.location = (x, y, z)
    s.collection.objects.link(o)


lamp(0.62, -2.3, 2.5, 30, r=0.2)
lamp(-2.805, -0.77, 1.235, 7, r=0.05)
def spot(at, to, k, size, c=(1, 0.66, 0.36)):
    o = bpy.data.objects.new("spot", bpy.data.lights.new("spot", "SPOT"))
    o.data.energy, o.data.color, o.data.spot_size, o.data.spot_blend, o.data.shadow_soft_size = k * lamps, c, size, 0.7, 0.03
    o.location = at
    o.rotation_euler = (Vector(to) - Vector(at)).to_track_quat("-Z", "Y").to_euler()
    s.collection.objects.link(o)
spot((1.62, -0.42, 1.38), (1.3, -0.5, 0.78), 34, 1.9)
spot((2.72, -1.24, 2.3), (2.98, -1.3, 1.5), 24, 1.7)
spot((-2.27, -0.62, 2.84), (-2.27, -0.2, 1.5), 55, 1.5)
case = bpy.data.objects.new("case", bpy.data.lights.new("case", "AREA"))
case.data.energy, case.data.color, case.data.shape, case.data.size, case.data.size_y = 10, (1, 0.62, 0.32), "RECTANGLE", 1.16, 0.02
case.location = (-2.27, -0.285, 1.885)
case.rotation_euler = (Vector((-2.27, -0.19, 1.5)) - case.location).to_track_quat("-Z", "Y").to_euler()
s.collection.objects.link(case)
case2 = case.copy()
case2.data = case.data.copy()
case2.data.energy, case2.data.size = 3.2, 0.7
case2.location = (-2.27, -0.3, 1.445)
case2.rotation_euler = (Vector((-2.27, -0.17, 1.15)) - case2.location).to_track_quat("-Z", "Y").to_euler()
s.collection.objects.link(case2)
# the rest of the flat, behind the visitor: a big soft window's worth of light
fill = bpy.data.objects.new("fill", bpy.data.lights.new("fill", "AREA"))
fill.data.energy = {"day": 190, "dusk": 45, "night": 9}[sky]
fill.data.color = {"day": (1, 0.93, 0.84), "dusk": (1, 0.72, 0.6), "night": (0.5, 0.62, 1)}[sky]
fill.data.size = 4.5
fill.location = (0, -7.9, 2.0)
fill.rotation_euler = (math.radians(80), 0, 0)
fill.visible_camera = False
s.collection.objects.link(fill)
for m, k in room.material.__globals__["GLOW"].items():
    mt = bpy.data.materials.get(m)
    if mt:
        mt.node_tree.nodes["Principled BSDF"].inputs["Emission Strength"].default_value = k[1] * {"neon": max(lamps * 2.2, 0.8), "lampglow": lamps * 0.5, "lantern": lamps * 0.32}[m]
v = bpy.data.materials["view"].node_tree.nodes["Principled BSDF"]
nt = bpy.data.materials["view"].node_tree
for k in list(v.inputs["Base Color"].links):
    nt.links.remove(k)
v.inputs["Base Color"].default_value = (0, 0, 0, 1)
v.inputs["Specular IOR Level"].default_value = 0
v.inputs["Emission Strength"].default_value = {"day": 1.5, "dusk": 1.1, "night": 0.6}[sky]

s.render.engine = "CYCLES"
s.cycles.samples = N
s.cycles.texture_limit_render = "2048"
s.cycles.use_denoising = True
s.cycles.max_bounces = 8
s.cycles.sample_clamp_indirect = 6
s.render.resolution_x, s.render.resolution_y = W, H
s.view_settings.view_transform = "AgX"
s.view_settings.look = "AgX - Medium High Contrast"
s.view_settings.exposure = {"day": 0.1, "dusk": 0.5, "night": 0.9}[sky]
s.render.filepath = out
t0 = time.time()
bpy.ops.render.render(write_still=True)
print("rendered in", round(time.time() - t0, 1), "s")
