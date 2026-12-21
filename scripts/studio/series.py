"""Blender 4.3. Run blender -b -P scripts/studio/series.py -- computer"""
from pathlib import Path
exec(Path('scripts/studio/objects.py').read_text())
ivory='eee0bf'
rim='9d9884'
deep='222733'
signal='ff6938'
def keycap(x,y,z,w,col,legend):
 box((x,y,z),(w,.39,.2),col,.055)
 if legend:label(legend,x,y,z+.101,.165,ivory if col==deep else ink)
def dial(x,y,z,r,h):
 cyl((x,y,z),r,h,coal,.03)
 cyl((x,y,z+h*.5),r*.92,.038,steel,.016)
 for j in range(32):
  a=tau*j/32
  cyl((x+r*cos(a),y+r*sin(a),z),.012,h*.8,steel,n=8)
if which=='computer':
 plate('bd6347',0)
 box((0,0,.24),(3.25,2.4,.48),rim,.12)
 box((0,0,1.96),(3.46,2.54,3.29),ivory,.18)
 box((0,-1.23,2.22),(2.99,.23,2.23),rim,.11)
 box((0,-1.32,2.22),(2.72,.24,1.98),ink,.117)
 box((0,-1.39,2.22),(2.51,.17,1.77),'203232',.084)
 for y,row in enumerate(['111110000','110011000','111111000','110000000','111111011']):
  for i,t in enumerate(row):
   if t=='1':box(((i-4)*.152,-1.49,2.16+(.31-y*.152)),(.155,.01,.155),'ffcc77+2',0)
 box((.7,-1.277,.83),(1.4,.04,.113),coal,.02)
 box((-1.24,-1.28,.8),(.2,.08,.2),signal,.02)
 for i in range(14):box((1.73,.97-i*.141,2.99),(.03,.049,.65),rim)
 box((0,-2.16,.135),(3.98,1.39,.27),ivory,.098)
 for j in range(3):
  for i in range(11):
   box(((i-5)*.338,-2.54+j*.38,.302),(.306,.332,.14),signal if i==0 and j==2 else rim if j==0 else ivory,.028)
 wire([(1.5,.4,.06),(2.2,.7,.06),(2.6,.65,.06),(2.8,.3,.06),(2.8,-.4,.06),(2.65,-.65,.06),(2.65,-1.52,.06)],.04,ivory)
 box((2.65,-1.95,.19),(.73,1.12,.38),ivory,.18)
 box((2.65,-1.72,.36),(.48,.37,.075),rim,.03)
 view(31,23,9.52,(.2,-.44,1.62))
elif which=='lines':
 plate('508274',0)
 box((0,0,.24),(2.72,4.14,.47),deep,.18)
 box((0,0,.46),(2.72,4.1,.24),ivory,.11)
 box((0,1.36,.62),(2.26,.84,.14),coal,.05)
 box((0,1.36,.7),(2.04,.57,.03),'aec6a3')
 label('3.14159265',.14,1.36,.72,.306,'142e29')
 for i,k in enumerate('AC()789/456*123-0.=+'):
  keycap((i%4-1.5)*.581,.56-i//4*.54,.64,.49,signal if k in '=A' else deep if k in '0123456789.' else 'b2ac98',k)
 view(24,52,7,(0,0,.35),-6)
elif which=='camera':
 plate('74948d',0)
 box((0,0,1.26),(3.98,1.57,2.44),steel,.18)
 box((0,0,1.2),(4,1.59,1.74),coal,.16)
 box((.06,0,2.51),(1.54,1.45,.64),steel,.15)
 box((.06,0,2.85),(.83,.88,.12),coal,.04)
 label('em  /  35',.1,-.737,2.55,.205,ink,face)
 dial(-1.37,.1,2.55,.35,.27);dial(1.34,.1,2.57,.42,.31)
 cyl((-1.34,-.42,2.53),.14,.2,signal)
 cyl((1.28,-.812,1.83),.124,.06,orange,r=face)
 for y,r,h,col in [(.87,.99,.21,steel),(1.04,.945,.18,black),(1.25,.913,.29,coal),(1.44,.927,.04,orange),(1.67,.9,.42,black),(1.9,.86,.06,steel),(1.947,.813,.07,ink),(1.99,.68,.054,deep),(2.03,.54,.04,black),(2.07,.42,.05,'19394a*'),(2.1,.28,.05,ink)]:
  cyl((0,-y,1.22),r,h,col,r=face)
 for i in range(88):
  a=tau*i/88
  cyl((.904*cos(a),-1.668,1.22+.904*sin(a)),.018,.34,'414044',r=face,n=8)
 ball((-.17,-2.14,1.4),(.106,.02,.071),'92cedb')
 view(-31,24,7.15,(0,-.45,1.32))
elif which in ['code','paper','pieces']:
 plate({'code':'436398','paper':'986343','pieces':'9b8cb0'}[which],0)
 col={'code':deep,'paper':ivory,'pieces':'ce6031'}[which]
 box((0,0,.19),(3.7,3.86,.37),col,.127)
 box((0,1.32,.37),(2.61,1.26,.09),steel,.05)
 box((.67,1.33,.435),(.56,.93,.062),col,.01)
 box((0,-.72,.382),(2.98,2.34,.057),'f5eede',.04)
 box((0,.25,.426),(2.98,.43,.037),'ff662b',.01)
 label({'code':'CodeGo','paper':'Notes','pieces':'Arch Extra'}[which],-.28,-.47,.422,.39,deep)
 for j in range(3):box((0,-.95-j*.331,.42),(2.58,.025,.023),rim)
 for x in [-1.637,1.637]:box((x,-1.59,.383),(.224,.27,.03),ink)
 view(22,51,7.41,(0,0,.2),8)
elif which=='block':
 plate('716391',0)
 box((0,0,.32),(3,4.7,.64),ivory,.26)
 box((0,1,.65),(2.68,2.32,.208),deep,.112)
 box((0,1,.756),(2,1.69,.06),'adc578')
 for y,row in enumerate(['00100010010','01111111110','01101010110','00111111100','00010001000','00100000100']):
  for x,t in enumerate(row):
   if t=='1':box(((x-5)*.122,1.07+(.32-y*.12),.79),(.123,.123,.02),'294644',0)
 for d in [(.33,1.13,.221),(1.13,.33,.222)]:box((-.731,-.96,.687),d,coal,.042)
 for i in range(2):cyl((.527+.51*i,-1.056+.28*i,.675),.241,.22,'bf3940',.045)
 for i in range(6):box((.46+.121*i,-1.932,.646),(.034,.49,.032),rim,.01,(0,0,.36))
 view(-25,47,7.83,(0,0,.4))
elif which=='air':
 # X runs tail to nose. Loft elliptical sections for a narrow-body twinjet.
 rings=[(-3.85,.02,.17),(-3.5,.117,.127),(-2.87,.254,.056),(-2.22,.344,.008),(-2,.35,0),(2.48,.35,0),(2.78,.344,-.004),(2.98,.318,-.019),(3.16,.268,-.046),(3.4,.202,-.081),(3.58,.116,-.099),(3.65,.025,-.104)]
 n=48;v=[];f=[]
 for x,r,z in rings:
  for i in range(n):v.append((x,r*cos(tau*i/n),r*sin(tau*i/n)+z))
 for k in range(len(rings)-1):
  for i in range(n):
   a=n*k+i;b=n*k+(i+1)%n;f.append((a,b,b+n,a+n))
 mesh(v,f,white,smooth=True)
 for d in [-1,1]:
  def wing(poly,z,t,m):
   poly=[(x,y*d) for x,y in poly];extrude(poly if d>0 else list(reversed(poly)),z,t,m,.024)
  wing([(-1.11,.22),(.94,.22),(-1.49,3.54),(-1.78,3.54),(-.98,1.19)],-.092,.078,'e1e4e7')
  wing([(-1.58,3.36),(-1.43,3.36),(-1.52,3.55),(-1.78,3.55)],-.04,.022,orange)
  wing([(-3.61,.12),(-2.67,.12),(-3.51,1.33),(-3.8,1.33)],.079,.054,white)
  for j in range(27):
   x=-2.23+j*.184
   if j not in (2,14,24):box((x,.344*d,.07),(.079,.026,.076),'334255',.012)
  for x in [-2.56,.29,2.59]:box((x,.344*d,.04),(.11,.014,.235),'9ca4ab',.007)
  for j in range(3):
   box((3.014+j*.088,d*(.219-j*.067),.199-j*.009),(.14,.125,.061),'1c2936',.018,(0,-.05,-d*.61))
  for j in range(2):
   wire([(-.94+j*.099,1.28*d,-.05),(-1.68+j*.056,3.33*d,-.05)],.007,'868d97')
  for j in range(3):box((-1.03-j*.18,d*(1.38+j*.57),-.124),(.43,.066,.094),'c1c6cd',.028)
  y=d*1.24
  box((.17,y,-.132),(1.24,.104,.38),'c7cbd0',.045)
  for x,r,l,m in [(.29,.215,.91,steel),(.51,.28,.84,white),(.94,.285,.08,steel),(.991,.244,.017,ink),(.997,.064,.043,steel)]:
   cyl((x,y,-.35),r,l,m,.038,along)
  for j in range(13):
   a=j*tau/13;box((1.002,y+.15*sin(a),-.35+.15*cos(a)),(.01,.014,.144),'495262',.002,(-a,0,0))
  box((-1.79,3.51*d,.07),(.127,.047,.31),orange,.02,(0,-.5,0))
 tail=[(-3.64,.15),(-2.15,.22),(-3.41,1.47),(-3.81,1.47)]
 o=extrude(tail,0,.088,orange);o.rotation_euler=face
 for j in range(3):
  box((-3.25-j*.1,0,1.14-j*.127),(.28,.093,.041),white,.008,(0,-.28,0))
 cyl((-2.35,0,.026),.342,.114,orange,.004,along)
 ball((-.19,0,.36),(.058,.04,.031),orange)
 plate('899caf',-2.6);light((-3,-3,8),1250,4);light((4,5,4),570,5,'cfdeff')
 view(30,45,8.35,(-.13,0,0),-8)
elif which=='mixer':
 # Discrete anodized controls and an orange matrix readout
 plate('cb401c',-.49)
 box((0,0,0),(5,3.5,.93),coal,.19)
 box((0,0,.459),(4.89,3.39,.082),'343638*',.039)
 box((0,0,.505),(4.79,3.31,.04),'2b2d2f',.02)
 box((-.64,.65,.528),(3.04,1.21,.06),ink,.03)
 for i in range(61):
  x=i*.045-1.998
  amp=(.06+.29*abs(sin(i*.23))**1.4)*(.64+.36*sin(i*1.23))
  box((x,.61,.565),(.019,amp*2,.011),led,.002)
 for i in range(22):box((-2+i*.13,.163,.565),(.012,.065 if i%4==0 else .03,.009),'f88945+1')
 label('HEARTH   /   01',-1.65,1.12,.563,.096,led)
 label('STEREO',.49,1.12,.563,.085,led)
 for x,y,r in [(1.57,.66,.54),(-1.7,-.84,.364),(-.63,-.84,.364),(.44,-.84,.364)]:
  cyl((x,y,.54),r*1.1,.07,ink)
  cyl((x,y,.688),r,.298,'101115*',.034)
  cyl((x,y,.842),r*.92,.038,'414342*',.016)
  for i in range(11):
   a=i*.47-.8
   box((x+r*1.21*cos(a),y+r*1.21*sin(a),.535),(.049,.009,.009),white,.001,(0,0,a))
  a=x*1.9+1.35
  box((x+r*.69*cos(a),y+r*.69*sin(a),.866),(r*.4,.031,.009),white,.002,(0,0,a))
 for i,name in enumerate(['RAIN','WIND','FIRE']):label(name,-1.7+i*1.07,-1.424,.531,.079,white)
 for i in range(3):
  box((1.56,-.52-i*.323,.59),(.95,.244,.122),orange if i==0 else '171818',.04)
  box((1.23,-.52-i*.323,.657),(.103,.024,.009),white if i==0 else led)
 for x in [-2.276,2.276]:
  for y in [-1.527,1.527]:
   cyl((x,y,.535),.055,.019,steel)
   box((x,y,.546),(.071,.014,.005),ink)
 for j in range(36):box((-1.9+.105*j,-1.751,-.036),(.051,.012,.348),ink,.005)
 light((-3,-4,8),940,4);light((1,5,5),1000,3);light((6,-2,1.7),280,3,'ff8967')
 view(19,53,6.42,(0,-.08,.16),-3)
elif which=='relief':
 from mathutils import noise
 n=290
 vertices=[];faces=[]
 for i in range(n):
  for j in range(n):
   x=12*(i/n-.5);y=10*(j/n-.5)
   h=noise.ridged_multi_fractal(Vector((x*.31,y*.32,1.3)),1.02,2.13,5,1.0,2.18)
   z=.93*h+.35*cos(x+y*.72)+.32*sin(x*2-y*.33)
   vertices.append((x,y,z))
   k=i*n+j
   if i*j>0:faces.append((k-n-1,k-1,k,k-n))
 mesh(vertices,faces,'779484',smooth=False)
 s.world.node_tree.nodes.get('Background').inputs[1].default_value=.21
 light((-8,5,4),2200,2,'fff2bb')
 light((1,-3,6),115,4,'aacae1')
 view(7,38,7.44,(.24,0,.95))
elif which=='disc':
 plate('b9bac1',-.18)
 cyl((0,0,-.08),2.71,.132,ink,.028,n=192)
 for i in range(72):
  a=1.04+.022*i
  if i%16!=0:wire([(a*cos(tau*j/160),a*sin(tau*j/160),-.017) for j in range(161)],.008,'313339*')
 cyl((0,0,0),.924,.025,'f95214',n=144)
 cyl((0,0,.017),.078,.011,black)
 label('SongRec',0,.36,.016,.308,ink)
 label('33   1/3    —    STEREO',0,-.41,.016,.072,ink)
 label('A',-.59,0,.016,.14,ink)
 for j in range(23):
  box((.42+j*.012,-.015,.016),(.006,.1+.08*sin(.63*j),.003),ink)
 root.rotation_euler[2]=.34
 light((-3,2,7),1200,3)
 light((-1,-4,7),400,3)
 view(0,63,6.7,(.34,0,0),-8)
elif which=='keys':
 plate('bab8b4',-.13)
 box((0,0,.25),(6.1,3.8,.73),steel,.19)
 box((0,0,.58),(5.83,3.5,.14),coal,.063)
 for j,row in enumerate(['1234567','QWERTYU','ASDFGHJ','ZXCVBNM']):
  for i,key in enumerate(row):
   x=(i-3)*.8;y=(1.5-j)*.819
   box((x,y,.78),(.754,.773,.58),orange if key=='E' else white,.091)
   label(key,x,y,1.076,.22,ink)
 light((-3,4,8),1070,4)
 view(26,41,4.52,(0,-.43,.95),-3)
elif which=='lens':
 plate('55504c',-1.42)
 for i,(r,h,m) in enumerate([(1.2,.22,steel),(1.27,.14,coal),(1.25,.25,ink),(1.18,.2,ink),(1.29,.19,black),(1.33,.81,'18181b'),(1.34,.19,ink),(1.31,.13,coal),(1.28,.07,orange),(1.32,.19,ink),(1.35,.49,black),(1.32,.16,'222227'),(1.29,.07,ink)]):
  if i==0:y=1.62
  cyl((0,y-h*.5,0),r,h,m,.015,face)
  if i in (5,10):
   for j in range(100):
    a=j*tau/100;box((r*sin(a),y-h*.5,r*cos(a)),(.029,h*.925,.033),'333339*',.004,(0,a,0))
  y-=h
 for i in range(7):cyl((0,y-.025*i,0),1.2-.05*i,.052,['37393e','191b1e'][i%2],.013,face)
 ball((0,y-.097,0),(.86,.194,.86),'141e2e*')
 label('1:1.4    50mm',0,y-.041,1.164,.106,white,face)
 light((-4,-5,7),1150,5);light((3,4,4),1250,3,'ffebce')
 view(36,28,5.25,(0,0,.26),13)
elif which=='server':
 plate('283241',-1)
 for z in range(3):
  box((0,0,z-.46),(5,3.8,.91),coal,.09)
  for j in range(40):
   box((-2.29+j*.091,-1.91,z-.46),(.046,.025,.59),ink)
  for j in range(4):box((1.85+j*.112,-1.91,z-.43),(.041,.036,.082),led if j<2 else white)
 view(-35,19,6,(0,-.8,.52))
elif which=='cube':
 plate('e2a543',-1)
 for x in [-1,1]:
  for y in [-1,1]:
   for z in [-1,1]:
    box((x*.85,y*.85,1+z*.85),(1.54,1.54,1.54),coal if x*y*z>0 else steel,.09)
 view(38,23,8,(0,0,1.1))
elif which=='lock':
 plate('a5a4ba',-1)
 box((0,0,.19),(3.43,1.21,2.38),'393552',.18)
 wire([(1.17*cos(i*pi/46),0,1+1.79*sin(i*pi/46)) for i in range(47)],.247,steel)
 cyl((0,-.62,.39),.28,.05,ink,.01,face)
 box((0,-.63,.02),(.24,.05,.69),ink)
 view(34,24,7.2,(0,0,1))
elif which=='sound':
 plate('c4c6c6',-1)
 for i in range(42):
  x=i*.132-2.67
  a=(.82+.37*sin(x*3))*(.36+1.38*(1-abs(x*.3)))*(.75+.25*cos(i*2.7))
  cyl((x,0,1),.061,a*2,ink if i<21 else orange,.06)
 view(9,24,6.52,(0,0,1))
else:
 raise ValueError(which)
if which in ("server","cube","lock","sound"):
 light((-4,-5,7),1250,4)
 light((2,6,6),900,3)
elif which in ("computer","lines","block","camera","code","pieces","paper"):
 light((-4,-5,7),1100,5,'ffe6c7')
 light((3,4,5),900,4,'ecfaff')
s.render.resolution_x=960;s.render.resolution_y=608;s.render.resolution_percentage=100
s.render.image_settings.file_format='WEBP';s.render.image_settings.quality=88
s.render.filepath=str(Path.cwd()/'public/studio'/(which+'.webp'))
op.render.render(write_still=True)
