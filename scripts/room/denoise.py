"""python denoise.py: cleans the baked lightmaps. Each is photographed flat, one ray a pixel, by Cycles with its denoiser on."""
import glob, os, time
import bpy
import numpy as np
import kit

OUT = os.path.join(kit.CACHE, "bake")
bpy.ops.wm.read_factory_settings(use_empty=True)
S = bpy.context.scene
S.render.engine = "CYCLES"
S.cycles.samples = 1
S.cycles.use_denoising = True
S.cycles.denoising_input_passes = "RGB"
S.cycles.pixel_filter_type = "BOX"
S.cycles.filter_width = 0.01
S.view_settings.view_transform = "Raw"
S.render.image_settings.file_format = "OPEN_EXR"
S.render.image_settings.color_depth = "16"
cam = bpy.data.cameras.new("c")
cam.type, cam.ortho_scale = "ORTHO", 1
co = bpy.data.objects.new("c", cam)
co.location = (0, 0, 1)
S.collection.objects.link(co)
S.camera = co
me = bpy.data.meshes.new("p")
me.from_pydata([(-0.5, -0.5, 0), (0.5, -0.5, 0), (0.5, 0.5, 0), (-0.5, 0.5, 0)], [], [(0, 1, 2, 3)])
uv = me.uv_layers.new(name="UVMap")
for i, c in enumerate(((0, 0), (1, 0), (1, 1), (0, 1))):
    uv.data[i].uv = c
S.collection.objects.link(bpy.data.objects.new("p", me))
m = bpy.data.materials.new("m")
m.use_nodes = True
nt = m.node_tree
nt.nodes.clear()
tex, em, out = nt.nodes.new("ShaderNodeTexImage"), nt.nodes.new("ShaderNodeEmission"), nt.nodes.new("ShaderNodeOutputMaterial")
tex.interpolation = "Closest"
nt.links.new(tex.outputs[0], em.inputs[0])
nt.links.new(em.outputs[0], out.inputs[0])
me.materials.append(m)
for f in sorted(glob.glob(f"{OUT}/*.npy")):
    if f.endswith(".clean.npy"):
        continue
    t0 = time.time()
    a = np.load(f).astype(np.float32)
    n = a.shape[0]
    img = bpy.data.images.new("in", n, n, float_buffer=True, is_data=True)
    px = np.ones((n, n, 4), np.float32)
    px[:, :, :3] = a[::-1]
    img.pixels.foreach_set(px.ravel())
    img.update()
    tex.image = img
    S.render.resolution_x = S.render.resolution_y = n
    S.render.filepath = f"{OUT}/tmp.exr"
    bpy.ops.render.render(write_still=True)
    r = bpy.data.images.load(f"{OUT}/tmp.exr")
    r.colorspace_settings.name = "Non-Color"
    q = np.empty(n * n * 4, np.float32)
    r.pixels.foreach_get(q)
    np.save(f.replace(".npy", ".clean.npy"), q.reshape(n, n, 4)[::-1, :, :3].astype(np.float16))
    bpy.data.images.remove(r)
    bpy.data.images.remove(img)
    print(os.path.basename(f), n, "mean", a.mean(), q.reshape(-1, 4)[:, :3].mean(), round(time.time() - t0, 1), "s")
