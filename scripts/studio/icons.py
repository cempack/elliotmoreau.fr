"""Render one object from the project root using Blender 4.3.
Coordinates use Z up and -Y forward.
Colours are sRGB with an optional * for metal or +strength for emission.
"""

import base64, random, re, sys, os
from math import cos, sin, pi, radians, degrees
from pathlib import Path
import bpy
from mathutils import Vector

D = bpy.data
O = bpy.ops
C = bpy.context
O.wm.read_factory_settings(use_empty=True)
S = C.scene
S.render.engine = "CYCLES"
S.cycles.samples = 14
S.cycles.max_bounces = 4
S.cycles.use_denoising = False
S.render.film_transparent = True
S.world = D.worlds.new("sky")
S.world.use_nodes = True
sky = S.world.node_tree.nodes["Background"].inputs
sky[0].default_value = (0.82, 0.9, 1, 1)
sky[1].default_value = 0.55
S.view_settings.view_transform = "AgX"
S.view_settings.look = "AgX - Medium High Contrast"


def rgb(h):
    return tuple((int(h[i : i + 2], 16) / 255) ** 2.2 for i in [0, 2, 4]) + (1,)


mats = {}


def mat(h):
    if h in mats:
        return mats[h]
    a = D.materials.new(h)
    a.use_nodes = True
    p = a.node_tree.nodes["Principled BSDF"].inputs
    p["Base Color"].default_value = rgb(h)
    p["Roughness"].default_value = 0.36
    if "+" in h:
        p["Emission Color"].default_value = rgb(h)
        p["Emission Strength"].default_value = float(h.split("+")[1])
    if "*" in h:
        p["Metallic"].default_value = 0.8
    mats[h] = a
    return a


parent = None


def group(pos=(0, 0, 0), size=1, r=(0, 0, 0)):
    o = D.objects.new("part", None)
    C.collection.objects.link(o)
    o.parent = parent
    o.location = pos
    o.scale = (size,) * 3
    o.rotation_euler = r
    return o


def done(o, h, r, b=0):
    o.parent = parent
    o.rotation_euler = r
    o.data.materials.append(mat(h))
    if b:
        m = o.modifiers.new("rim", "BEVEL")
        m.width = b
        m.segments = 4
        m.harden_normals = True
        m = o.modifiers.new("normals", "WEIGHTED_NORMAL")
    return o


def box(pos, sz, h, b=0.02, r=(0, 0, 0)):
    O.mesh.primitive_cube_add(size=1, location=pos)
    o = C.object
    for v in o.data.vertices:
        for i in range(3):
            v.co[i] *= sz[i]
    return done(o, h, r, min(b, min(sz) * 0.49))


def cyl(pos, a, d, h, b=0.014, r=(0, 0, 0), v=48, t=None):
    O.mesh.primitive_cone_add(vertices=v, radius1=a, radius2=t if t != None else a, depth=d, location=pos)
    return done(C.object, h, r, min(b, d * 0.49))


def ball(pos, a, h, sz=(1, 1, 1), r=(0, 0, 0)):
    O.mesh.primitive_uv_sphere_add(radius=a, location=pos, segments=40, ring_count=24)
    o = C.object
    o.scale = sz
    for p in o.data.polygons:
        p.use_smooth = True
    return done(o, h, r)


def wire(points, d, h):
    cv = D.curves.new("line", "CURVE")
    cv.dimensions = "3D"
    cv.bevel_depth = d
    cv.bevel_resolution = 3
    sp = cv.splines.new("POLY")
    sp.points.add(len(points) - 1)
    for p, co in zip(sp.points, points):
        p.co = (*co, 1)
    o = D.objects.new("cable", cv)
    C.collection.objects.link(o)
    o.parent = parent
    cv.materials.append(mat(h))
    return o


def light(pos, w, s, c="ffffff", target=(0, 0, 0), point=False):
    O.object.light_add(type="POINT" if point else "AREA", location=pos)
    o = C.object
    o.data.energy = w
    o.data.color = rgb(c)[:3]
    if point:
        o.data.shadow_soft_size = s
    else:
        o.rotation_euler = (Vector(target) - Vector(pos)).to_track_quat("-Z", "Y").to_euler()
        o.data.shape = "DISK"
        o.data.size = s


def render(name, size, z=1.2, az=30, el=24, w=850, h=None, tar=None):
    O.object.camera_add()
    cam = C.object
    S.camera = cam
    cam.data.type = "ORTHO"
    cam.data.ortho_scale = size
    a = radians(az)
    e = radians(el)
    v = Vector((sin(a) * cos(e), -cos(a) * cos(e), sin(e)))
    cam.location = Vector(tar or (0, 0, z)) + v * 21
    cam.rotation_euler = (-v).to_track_quat("-Z", "Y").to_euler()
    S.render.resolution_x = w
    S.render.resolution_y = h or w
    S.render.resolution_percentage = 100
    S.render.filepath = str((Path.cwd() / "public/studio") / (name + ".png"))
    O.render.render(write_still=True)


iv = "ffebc5"
put = "bcad96"
och = "ffad24"
red = "f3421b"
ink = "191f24"
grey = "444948"
dark = "0d171a"
teal = "388e80"
blue = "3276dc"
mint = "aee8ce"
wood = "ae5731"
peach = "fd995e"
gold = "fdb353*"
brass = "c18849*"
white = "fffaeb"
black = "0e0e17"
face = (pi / 2, 0, 0)
# Geometry for the emOS library artwork. One object per project cover.
which=sys.argv[-1]
parent=group()
angle,z,pitch,size=-25,0,20,5.2
scarlet='f9321d'
def metal(x,y,z,a,d,m,rot=face):
 cyl((x,y,z),a,d,m,.038,rot)
def label(value,x,y,z,sz,h):
 f=D.curves.new('text','FONT');f.body=value;f.size=sz;f.align_x="CENTER";f.align_y="CENTER";f.extrude=.01
 o=D.objects.new('letter',f);C.collection.objects.link(o);o.parent=parent
 o.location=(x,y,z);o.rotation_euler=face;f.materials.append(mat(h))
if which=='plane':
 # Twin float bush plane, seen slightly above its wings.
 parent.rotation_euler=(.19,-.19,0)
 angle=39; pitch=21; size=6.75
 ball((0,0,.1),1,white,(2.21,.56,.58))
 ball((.06,0,.07),1,red,(2.26,.569,.41))
 ball((.55,0,.54),1,'202f42',(.9,.48,.52))
 for y in [-.46,.46]:
  box((.45,y,.63),(.079,.05,.65),white)
  box((.96,y,.65),(.1,.05,.54),white,r=(0,-.52,0))
  box((.35,y,.39),(1.54,.12,.17),white)
  box((.36,y*1.41,-.43),(.12,.12,1.15),grey)
  ball((.18,y*1.41,-1),1,white,(1.86,.24,.24))
  ball((.18,y*1.41,-1.06),1,red,(1.8,.244,.21))
  box((.26,y*3,.37),(.068,.086,2.1),grey,r=(-y*2.15,0,0))
 for y,w,c in [(0,4.6,white),(2.6,.6,red),(-2.6,.6,red)]:
  box((.48,y,1.01),(1.37,w,.155),c,.076)
 for y in [-2,2]:box((.48,y,1.014),(1.38,.14,.164),scarlet)
 box((-1.79,0,.31),(.76,2,.12),white,.06)
 ball((-1.86,0,.56),1,red,(.42,.09,.75))
 box((-1.89,0,.86),(.77,.19,.12),white,.055)
 for x,a,d,h in [(1.74,.53,.42,red),(1.99,.445,.1,ink),(2.13,.207,.28,white)]:
  metal(x,0,.1,a,d,h,(0,pi/2,0))
 box((2.08,0,.1),(.1,.14,2.3),ink,.04,(.48,0,0))
elif which=='cans':
 size=4.5;pitch=21;angle=26
 parent.rotation_euler=(.07,-.38,0)
 for t,d,m in [(.0,.21,ink),(.14,.16,iv)]:
  wire([((1.37+t)*cos(i*pi/40),0,(1.45+t)*sin(i*pi/40)) for i in range(41)],d,m)
 for s in [-1,1]:
  box((1.45*s,0,-.42),(.18,.37,1),brass,.075)
  for a,h,d,m in [(1.04,.83,.49,ink),(1.38,.83,.34,iv),(1.59,.715,.15,red),(1.67,.43,.115,iv)]:
   metal(a*s,0,-.76,h,d,m,(0,pi/2,0))
  metal(1.76*s,0,-.76,.18,.058,red,(0,pi/2,0))
elif which=='school':
 angle=-31;pitch=32;size=5.35
 for i,m in enumerate([blue,'f6a925','db4532']):
  parent=group((0,0,-1.17+i*.65),r=(0,0,[.1,-.12,.03][i]))
  for k in [-1,1]:box((0,0,k*.236),(2.78,1.9,.108),m,.055)
  box((0,0,0),(2.55,1.72,.39),white)
  box((-1.295,0,0),(.21,1.88,.5),m,.09)
  for j in [-.13,0,.13]:box((0,-.864,j),(2.43,.013,.013),put)
  parent=parent.parent
 parent=group((0,-.1,.74),r=(0,0,.54))
 cyl((0,0,0),.18,3.35,och,.012,(0,pi/2,0),v=6)
 cyl((1.99,0,0),.18,.7,iv,.01,(0,pi/2,0),v=6,t=.01)
 cyl((2.22,0,0),.063,.26,ink,.01,(0,pi/2,0),v=6,t=.01)
 metal(-1.54,0,0,.19,.28,'b0bac2*',(0,pi/2,0))
 metal(-1.84,0,0,.18,.36,'f48996',(0,pi/2,0));parent=parent.parent
elif which in ['setup','code','server','store']:
 angle=-27;size=5.2;pitch=20
 if which=='server':
  for i in range(3):
   a=-.98+i*.98
   box((0,0,a),(3.1,2.4,.93),put,.14);box((0,-1.14,a),(2.76,.21,.65),ink,.1)
   for j in range(10):box((-.99+j*.134,-1.26,a),(.057,.07,.33),grey)
   for j in range(2):metal(.76+.3*j,-1.28,a,.086,.07,['74fedf+1','ffc77a+1'][j])
 else:
  box((0,0,0),(3.54,.8,2.73),{'setup':'6188ff','store':och,'code':'52aa95'}[which],.23)
  box((0,-.39,-.07),(3.2,.11,2.16),'17222c',.06)
  for j in range(3):metal(-1.32+.25*j,-.415,1.19,.075,.05,white)
  label({'setup':'>_','code':'</>','store':'+'}[which],0,-.5,0,1.45,'fff6d8+1.3')
elif which=='key':
 angle=-28;size=4.7;pitch=17
 parent.rotation_euler=(0,.57,0)
 wire([(-.98+cos(i*pi/26)*.82,0,.82*sin(i*pi/26)) for i in range(53)],.26,'ffb235*')
 box((.94,0,0),(2.4,.31,.37),'ffbf33*',.09)
 for j in [1.32,1.94]:box((j,0,-.31),(.36,.32,.82),'ffbf33*',.072)
elif which=='pods':
 size=4.5;angle=18
 for s in [-1,1]:
  old=parent
  parent=group((.85*s,0,.55),r=(.15,.28*s,.44*s))
  ball((0,0,0),.76,white,(1,1,1.19))
  ball((-.26*s,-.6,.1),.43,ink,(.82,.54,1))
  metal(.24*s,0,-.98,.275,2.17,white,(0,0,0));metal(.24*s,0,-2.07,.27,.12,'b1b8c2*',(0,0,0))
  parent=old
elif which=='notes':
 angle=-24;size=4.7;parent.rotation_euler=(.1,.14,.1)
 box((0,0,0),(2.7,.76,3.42),blue,.14)
 box((.06,0,0),(2.6,.52,3.16),iv,.02)
 box((-.98,-.38,0),(.22,.15,3.4),'182f61')
 for i in range(3):box((.19,-.39,.83-i*.29),(1.38 if i<2 else .87,.1,.112),white)
 box((.62,0,-1.61),(.28,.11,1.07),red)
elif which=='box':
 angle=-36;pitch=31;size=4.65
 box((0,0,0),(2.64,2.64,2.48),'c77e3d',.077)
 box((0,0,.78),(2.75,2.75,.97),'efad62',.048)
 box((.17,0,.72),(.57,2.8,1.18),'f2d896')
 box((-.63,-1.343,-.48),(.82,.094,.72),white)
 for j in range(5):box((-.87+j*.127,-1.4,-.48),(.041,.02,.44),ink)
else: raise ValueError(which)
light((-4,-5,6),780,5,'ffe4c5');light((4,-4,4),310,3,'d3e2ff');light((2,3,4),1040,3,'ffb972')
sky[1].default_value=.43
S.cycles.samples=12
render(which,size,z,angle,pitch,240)
