import math,bpy,sys,random
from math import *
from mathutils import Vector
from pathlib import Path
random.seed(31)
op=bpy.ops
op.wm.read_factory_settings(use_empty=True)
c=bpy.context
s=c.scene
s.render.engine='CYCLES'
s.cycles.samples=19
s.cycles.max_bounces=4
s.cycles.use_denoising=False
s.world=bpy.data.worlds.new("wrap")
s.world.use_nodes=True
s.view_settings.view_transform='AgX'
s.view_settings.look="AgX - Medium High Contrast"
s.world.node_tree.nodes.get('Background').inputs[1].default_value=.4
def color(h):return tuple((int(h[i:i+2],16)/255)**2.2 for i in [0,2,4])+(1,)
cache={}
def mat(h):
 if h in cache:return cache[h]
 a=bpy.data.materials.new(h);a.use_nodes=True
 p=a.node_tree.nodes.get("Principled BSDF")
 p.inputs['Base Color'].default_value=color(h)
 p.inputs['Metallic'].default_value=.87 if '*' in h else .03
 p.inputs['Roughness'].default_value=.26 if '*' in h else .42
 if '+' in h:
  p.inputs['Emission Color'].default_value=color(h)
  p.inputs['Emission Strength'].default_value=float(h.split('+')[1])
 cache[h]=a;return a
def obj(o,h,r=(0,0,0),b=0,par=True,sm=False):
 if par:o.parent=root
 o.rotation_euler=r;o.data.materials.append(mat(h))
 if sm:
  for f in o.data.polygons:f.use_smooth=True
 if b:
  m=o.modifiers.new('bevel','BEVEL');m.width=b;m.segments=4;m.harden_normals=True
  o.modifiers.new('normals','WEIGHTED_NORMAL')
 return o
def box(pos,sz,h,b=.02,r=(0,0,0),par=True):
 op.mesh.primitive_cube_add(size=1,location=pos)
 for v in c.object.data.vertices:
  for i in range(3):v.co[i]*=sz[i]
 return obj(c.object,h,r,min(b,min(sz)*.49),par)
def cyl(pos,a,d,h,b=.007,r=(0,0,0),n=96,t=None):
 op.mesh.primitive_cone_add(vertices=n,radius1=a,radius2=t if t!=None else a,depth=d,location=pos)
 return obj(c.object,h,r,min(d*.45,b))
def ball(pos,sz,h):
 op.mesh.primitive_uv_sphere_add(radius=1,location=pos,segments=40,ring_count=18)
 c.object.scale=sz
 return obj(c.object,h,sm=True)
def mesh(v,f,h,b=0,smooth=False):
 m=bpy.data.meshes.new("geometry");m.from_pydata(v,[],f);m.update()
 o=bpy.data.objects.new('shape',m);c.collection.objects.link(o)
 return obj(o,h,b=b,sm=smooth)
def extrude(poly,z,d,h,b=.012):
 n=len(poly);return mesh([(x,y,u) for u in (z-d/2,z+d/2) for x,y in poly],[list(reversed(range(n))),list(range(n,2*n))]+[(i,(i+1)%n,n+(i+1)%n,n+i) for i in range(n)],h,b)
def wire(coords,d,h):
 cv=bpy.data.curves.new('line','CURVE');cv.dimensions='3D';cv.bevel_depth=d;cv.bevel_resolution=3
 sp=cv.splines.new('POLY');sp.points.add(len(coords)-1)
 for p,co in zip(sp.points,coords):p.co=(*co,1)
 o=bpy.data.objects.new('wire',cv);c.collection.objects.link(o);o.parent=root;cv.materials.append(mat(h))
def label(name,x,y,z,size,h,r=(0,0,0)):
 cv=bpy.data.curves.new('logo','FONT');cv.body=name;cv.size=size;cv.align_x='CENTER';cv.align_y='CENTER'
 o=bpy.data.objects.new('letter',cv);c.collection.objects.link(o);o.parent=root;o.location=(x,y,z);o.rotation_euler=r;cv.materials.append(mat(h))
def light(pos,w,a,h='ffffff'):
 op.object.light_add(type='AREA',location=pos);o=c.object;o.data.energy=w;o.data.color=color(h)[:3];o.data.size=a
 o.rotation_euler=(-Vector(pos)).to_track_quat('-Z','Y').to_euler()
def view(az,el,scale,tar=(0,0,0),roll=0):
 op.object.camera_add();o=c.object;s.camera=o;o.data.type='ORTHO';o.data.ortho_scale=scale
 a=radians(az);e=radians(el);v=Vector((cos(e)*sin(a),-cos(e)*cos(a),sin(e)))
 o.location=Vector(tar)+v*22;o.rotation_euler=(-v).to_track_quat('-Z','Y').to_euler();o.rotation_euler.rotate_axis('Z',radians(roll))
def plate(h,z):box((0,0,z-.2),(160,160,.4),h,0,par=False)
root=bpy.data.objects.new("assembly",None);c.collection.objects.link(root)
white='f3f5f4';coal='1c1e22';steel='aeb4bc*';ink='0b0d13';black='161719';silver='e4e6e9*';orange='ff4c11';led='ff5b10+3.1';face=(pi/2,0,0);along=(0,pi/2,0)
which=sys.argv[-1]
