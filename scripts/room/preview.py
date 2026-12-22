"""python preview.py out.png [day|dusk|night] [width] [height] [samples] [shot]"""
import math, sys, time
import bpy
from mathutils import Vector, Euler
import room

out, sky = sys.argv[1], (sys.argv[2:] or ["day"])[0]
W, H, N = [int(v) for v in (sys.argv[3:6] + ["960", "600", "24"][len(sys.argv[3:6]):])]
shot = (sys.argv[6:] or ["home"])[0]
SHOTS = {
    "home": ((0.1, -7.5, 1.72), (0.04, 0, 1.36), 34.5),
    "tall": ((-0.1, -7.6, 1.7), (-0.1, 0, 1.4), 46),
    "desk": ((1.75, -2.2, 1.35), (1.75, -0.3, 1.18), 45),
    "library": ((-2.2, -2.2, 1.5), (-2.25, 0, 1.45), 45),
    "records": ((-1.15, -1.75, 1.4), (-2.9, -1.62, 0.92), 48),
    "globe": ((1.1, -4.4, 1.45), (2.35, -2.4, 0.62), 45),
    "floor": ((0.3, -4.1, 1.1), (0.35, -2.5, 0.12), 40),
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
    "night": ((0.1, 0.17, 0.42), 0.35, (0.5, 0.65, 1.0), 0.6, 38, -18, 1.0),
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


lamp(-1.3, -2.3, 2.1, 60, r=0.2)
# the rest of the flat, behind the visitor: a big soft window's worth of light
fill = bpy.data.objects.new("fill", bpy.data.lights.new("fill", "AREA"))
fill.data.energy = {"day": 190, "dusk": 45, "night": 5}[sky]
fill.data.color = {"day": (1, 0.93, 0.84), "dusk": (1, 0.72, 0.6), "night": (0.5, 0.62, 1)}[sky]
fill.data.size = 4.5
fill.location = (0, -7.9, 2.0)
fill.rotation_euler = (math.radians(80), 0, 0)
fill.visible_camera = False
s.collection.objects.link(fill)
for m, k in room.material.__globals__["GLOW"].items():
    mt = bpy.data.materials.get(m)
    if mt:
        mt.node_tree.nodes["Principled BSDF"].inputs["Emission Strength"].default_value = k[1] * {"neon": max(lamps, 0.55), "lampglow": lamps, "lantern": lamps}[m]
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
