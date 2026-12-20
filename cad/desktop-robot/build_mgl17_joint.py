"""MGL17-G50 drawing-based exterior and separate, machinable joint hardware.
mm; +Z motor-to-output. Manufacturer A4194 rev 0 (2025-02-27).
No vendor STEP or internal planetary geometry is asserted.
"""
import cadquery as cq, math,json,pathlib,hashlib
OUT=pathlib.Path(__file__).resolve().parents[2]/'public/desktop-robot/cad'
parts=[]
def solid(s):return s.val() if isinstance(s,cq.Workplane) else s

def add(name,s,group,motion='fixed',material='6061 aluminium',note=''):
 s=solid(s).clean()
 assert s.isValid() and len(s.Solids())==1,name
 v,f=s.tessellate(.10,.10)
 parts.append(dict(name=name,category=group,motion=motion,material=material,color={'Vendor':'#909ba4','Shaft':'#b5bdc4','Key':'#c8a85b','Fixed bracket':'#667f88','Rotor':'#1c9380','Bearing':'#9eabb5','Fastener':'#26383f'}[group],vertices=[round(x,6) for vv in v for x in vv.toTuple()],indices=[x for ff in f for x in ff],description=note,volumeMm3=s.Volume(),boundsMm=[[s.BoundingBox().xmin,s.BoundingBox().ymin,s.BoundingBox().zmin],[s.BoundingBox().xmax,s.BoundingBox().ymax,s.BoundingBox().zmax]]))
 shapes.append((name,s))

def cyl(r,z0,z1,bore=0):
 s=cq.Workplane('XY').circle(r)
 if bore:s=s.circle(bore)
 return s.extrude(z1-z0).translate((0,0,z0))

def box(x0,x1,y0,y1,z0,z1):return cq.Workplane('XY').box(x1-x0,y1-y0,z1-z0).translate(((x0+x1)/2,(y0+y1)/2,(z0+z1)/2))
def drill(s,r,z0,z1,x=0,y=0):return solid(s).cut(solid(cyl(r,z0,z1)).translate((x,y,0)))
def hexprism(r,z0,z1):return cq.Workplane('XY').polygon(6,2*r).extrude(z1-z0).translate((0,0,z0))
def bolt(name,x,y,seat,length,d=3,motion='fixed',axis='z'):
 # Seat is the under-head plane; shank extends toward -Z. Threads use callouts, not fake helices.
 s=cyl(d/2,seat-length,seat).union(cyl({3:2.75,4:3.5,5:4.25,6:5}[d],seat,seat+{3:3,4:4,5:5,6:6}[d]))
 s=s.cut(hexprism({3:1.4434,4:1.7321,5:2.3094,6:2.8868}[d],seat+1,seat+{3:4,4:5,5:6,6:7}[d]))
 s=solid(s)
 if axis=='x':s=s.rotate((0,0,0),(0,1,0),90).translate((0,y,x))
 else:s=s.translate((x,y,0))
 add(name,s,'Fastener',motion,'steel',f'M{d} × {length}, socket head; thread cosmetic omitted.')
shapes=[]
# Vendor case profile: controlled interfaces exact; undimensioned case seams are exterior approximations.
plate=cq.Workplane('XY').polyline([(-16.9,-21),(16.9,-21),(21,-16.9),(21,16.9),(16.9,21),(-16.9,21),(-21,16.9),(-21,-16.9)]).close().extrude(4.7)
for x in [-15.5,15.5]:
 for y in [-15.5,15.5]:plate=drill(plate,1.75,-1,5,x,y)
plate=drill(plate,11.015,-1,2.3);plate=drill(plate,2.5,-1,26)
add('MGL17 rear NEMA17 adapter',plate,'Vendor',material='vendor assembly',note='42 mm square, 4.7 mm adapter, 31 mm / Ø3.5 motor pattern and Ø22 register. Coupling access and undimensioned profiles are provisional.')
case=solid(cyl(25,4.7,55)).fuse(solid(cyl(27,55,66)))
case=drill(case,2.5,0,25.5)
for k in range(4):case=drill(case,1.65,58,67,17.5*math.cos(k*math.pi/2),17.5*math.sin(k*math.pi/2))
add('MGL17 sealed planetary case',case,'Vendor',material='vendor assembly',note='66 mm motor-to-output face; conservative Ø54 exterior clearance envelope. Four M4 tapped 8 mm on Ø35 PCD represented by pilot bores. No invented internal gears.')
add('MGL17 Ø25 front register',cyl(12.5,66,68,5),'Vendor',material='vendor assembly')
shaft=cyl(5,66,69.5).union(cyl(4,69.5,87.5))
# 3 mm keyseat, 14 mm long; key protrusion yields 9.2 mm overall height with the shaft.
shaft=shaft.cut(box(-1.5,1.5,2.2,5,71.5,85.5));shaft=drill(shaft,1.25,77.5,89)
add('MGL17 keyed Ø8 output shaft',shaft,'Shaft','output','vendor steel','21.5 mm projection; Ø8 shaft after Ø10 root, 3 mm keyseat, M3 end thread 10 mm deep (pilot shown).')
key=box(-1.5,1.5,2.2,5.2,71.5,85.5)
add('3 × 3 × 14 output key',key,'Key','output','steel','Key envelope; vendor key end radii must be confirmed.')
# Six-mm stationary plate bolts to the commercial FRONT face, not the rotating shaft.
front=box(-44,36,-36,36,66,72);front=drill(front,12.525,65,73)
for k in range(4):
 x,y=17.5*math.cos(k*math.pi/2),17.5*math.sin(k*math.pi/2)
 front=drill(front,2.25,65,73,x,y);bolt(f'M4 × 12 gearbox mounting screw {k+1}',x,y,72,12,4)
# Back bridge holes: drill along radial X, matching the two side plates.
def xhole(s,r,x0,x1,y,z):return solid(s).cut(cq.Solid.makeCylinder(r,x1-x0,cq.Vector(x0,y,z),cq.Vector(1,0,0)))
for y in [-18,18]:front=xhole(front,1.65,-44,-32,y,69)
for x in [-30,30]:
 for y in [-30,30]:front=drill(front,2.25,65,73,x,y)
add('Fixed front gearbox mounting cheek',front,'Fixed bracket',note='6 mm 6061 plate, Ø25.05 register clearance, four Ø4.5 holes on Ø35 PCD. Install its M4 bolts before the output hub.')
# Keyed clamping hub: metal, not a printed set-screw block.
hub=cyl(12,69.5,86.5,4.005).union(cyl(20,86.5,90.5,4.005))
hub=hub.cut(box(-1.55,1.55,0,5.4,69,91))
hub=hub.cut(box(0,13,-.4,.4,69,86.5))
# Tangential M3 clamp hole and cap-head recess along Y, x=9 / z=77.5.
hub=solid(hub).cut(cq.Solid.makeCylinder(1.7,8.5,cq.Vector(9,-8.5,77.5),cq.Vector(0,1,0)))
hub=hub.cut(cq.Solid.makeCylinder(1.25,9,cq.Vector(9,.4,77.5),cq.Vector(0,1,0)))
hub=hub.cut(cq.Solid.makeCylinder(3,7,cq.Vector(9,-13.5,77.5),cq.Vector(0,1,0)))
for k in range(4):hub=drill(hub,1.7,85.5,91.5,16*math.cos(math.pi/4+k*math.pi/2),16*math.sin(math.pi/4+k*math.pi/2))
add('Machined Ø8 keyed split-clamp hub',hub,'Rotor','output',note='8.01 mm nominal reamed bore; 3.1 mm keyway; 0.8 mm slit. Seat at the Ø10 shaft shoulder. Ø40 × 4 flange / four M3 clearance holes on Ø32 PCD. Clamp screw M3 × 12.')
# Axial retention via the factory shaft-end thread; independent of the clamp friction.
add('Output hub axial washer',cyl(6,90.5,91.5,1.7),'Fastener','output','steel')
bolt('M3 × 10 hub axial retaining screw',0,0,91.5,10,3,'output')
# Opposite support bearing: the keyed shaft transmits torque, the fork supports the link at both sides.
back=box(-44,36,-36,36,147.5,153.5);back=drill(back,8.25,146.5,149);back=drill(back,10.505,148.5,154.5)
for k in range(3):back=drill(back,1.25,146.5,154.5,16*math.cos(k*2*math.pi/3),16*math.sin(k*2*math.pi/3))
for y in [-18,18]:back=xhole(back,1.65,-44,-32,y,150.5)
add('Fixed opposite 6801 bearing cheek',back,'Fixed bracket',note='6 mm plate; 1 mm outer-race lip, Ø21.01 × 5 bearing pocket; 16.5 mm shoulder clearance. Outer-race fits require shop tolerance selection.')
add('6801 bearing 12 × 21 × 5 envelope',cyl(10.5,148.5,153.5,6),'Bearing',material='steel bearing',note='Catalog envelope only; rolling elements and race splits omitted.')
ret=cyl(20,153.5,155.5,8.25)
for k in range(3):
 x,y=16*math.cos(k*2*math.pi/3),16*math.sin(k*2*math.pi/3)
 ret=drill(ret,1.7,152.5,156.5,x,y);bolt(f'M3 × 8 bearing retainer screw {k+1}',x,y,155.5,8)
add('6801 outer-race retaining cover',ret,'Fixed bracket')
stub=cyl(15,142.5,145.5).union(cyl(8,145.5,148.5)).union(cyl(5.995,148.5,157.5))
stub=drill(stub,2.5,145.5,159)
for k in range(4):stub=drill(stub,1.7,141.5,146.5,12*math.cos(math.pi/4+k*math.pi/2),12*math.sin(math.pi/4+k*math.pi/2))
add('Turned opposite trunnion shaft',stub,'Rotor','output','steel','Ø11.99 bearing journal, Ø16 shoulder, Ø30 fixing flange, M6 end thread; 4 M3 attachment holes on Ø24 PCD.')
add('Trunnion inner-race spacer',cyl(8,153.5,157.5,6.05),'Rotor','output','steel')
add('Trunnion M6 washer',cyl(8,157.5,158.5,3.2),'Fastener','output','steel')
stud=cyl(3,146.5,158.5).union(cyl(4,158.5,168.5)).union(cyl(6.5,168.5,174.5)).cut(hexprism(2.8868,170,176))
add('M6 threaded / Ø8 shoulder levelling pivot',stud,'Fastener','output','steel','12 mm M6 threaded end, 10 mm Ø8 shoulder; retains the trunnion and provides a separate passive-lever pivot. Custom shoulder stud.')
add('Levelling pivot inner spacer',cyl(6,158.5,161.5,4.05),'Fastener','output','steel')
add('Levelling pivot outer washer',cyl(6,167.5,168.5,4.05),'Fastener','output','steel')
bridge=solid(box(-50,-44,-25,25,66,153.5)).fuse(solid(box(-74,-44,-15,15,100.5,132.5))).cut(solid(box(-75,-43,-10.1,10.1,106.4,126.6)))
for x in [-68,-56]:bridge=solid(bridge).cut(cq.Solid.makeCylinder(2.75,8,cq.Vector(x,9,116.5),cq.Vector(0,1,0)))
for z in [92.5,140.5]:
 for y in [-10,10]:bridge=xhole(bridge,2.75,-51,-43,y,z)
for z in [69,150.5]:
 for y in [-18,18]:
  bridge=xhole(bridge,2.25,-51,-43,y,z)
  # Build a cap screw directed +X into the tapped end of each cheek.
  s=cyl(2,-16,0).union(cyl(3.5,0,4)).cut(hexprism(1.7321,1,5))
  s=solid(s).rotate((0,0,0),(0,1,0),-90).translate((-50,y,z))
  add(f'M4 × 16 yoke bridge screw {z:g}/{y:g}',s,'Fastener',material='steel')
add('Fixed rear U-yoke bridge',bridge,'Fixed bracket',note='6 mm 6061 plate behind the rotating links, with four M4 clearance holes. The yoke stays fixed while both link cheeks rotate.')
# Two rotating cheeks hold a split 2020 end block; no solid cosmetic beam through the axis.
for side,(z0,z1) in [('gear side',(90.5,94.5)),('bearing side',(138.5,142.5))]:
 cheek=solid(cyl(28,z0,z1)).fuse(solid(box(0,55,-15,15,z0,z1)))
 if side=='gear side':
  cheek=drill(cheek,6.2,z0-1,z1+1)
  for k in range(4):
   x,y=16*math.cos(math.pi/4+k*math.pi/2),16*math.sin(math.pi/4+k*math.pi/2)
   cheek=drill(cheek,1.7,z0-1,z1+1,x,y)
   bolt(f'M3 × 12 hub-to-cheek screw {k+1}',x,y,z1,12,3,'output')
   nut=solid(hexprism(3.1754,84.1,86.5)).cut(solid(cyl(1.5,83.1,87.5)))
   add(f'Hub-to-cheek captive M3 nut {k+1}',nut.translate((x,y,0)),'Fastener','output','steel')
 else:
  cheek=drill(cheek,3.2,z0-1,z1+1)
  for k in range(4):
   x,y=12*math.cos(math.pi/4+k*math.pi/2),12*math.sin(math.pi/4+k*math.pi/2)
   cheek=drill(cheek,1.7,z0-1,z1+1,x,y)
   bolt(f'M3 × 10 trunnion flange screw {k+1}',x,y,145.5,10,3,'output')
   nut=solid(hexprism(3.1754,136.1,138.5)).cut(solid(cyl(1.5,135,140)))
   add(f'Trunnion flange M3 nut {k+1}',nut.translate((x,y,0)),'Fastener','output','steel')
 for y in [-10,10]:cheek=drill(cheek,2.25,z0-1,z1+1,45,y)
 add('Rotating link cheek — '+side,cheek,'Rotor','output',note='4 mm 6061 plate. Two M4 × 12 end-block screws; cheek-to-hub and trunnion patterns are separate.')
block=box(35,70,-15,15,94.5,138.5).cut(box(34,71,-10.1,10.1,106.4,126.6))
for x in [45]:
 for y in [-10,10]:
  block=drill(block,1.65,94,104.5,x,y);block=drill(block,1.65,128.5,139,x,y)
for x in [45,60]:block=solid(block).cut(cq.Solid.makeCylinder(2.75,8,cq.Vector(x,9,116.5),cq.Vector(0,1,0)))
add('2020 machined end clamp block',block,'Rotor','output',note='20.2 mm square extrusion pocket, four blind M4 side threads, two M5 screws into extrusion T-nuts. 150 mm 2020 starts 35 mm from each axis.')
# Tangential hub clamp screw, underneath a real socket counterbore.
s=cyl(1.5,-12,0).union(cyl(2.75,0,3)).cut(hexprism(1.4434,1,4))
s=solid(s).rotate((0,0,0),(1,0,0),90).translate((9,-6.5,77.5))
add('M3 × 12 keyed-hub clamp screw',s,'Fastener','output','steel')

for y in [-10,10]:
 bolt(f'M4 × 12 bearing-side end-block screw {y}',45,y,142.5,12,4,'output')
 s=cyl(2,-12,0).union(cyl(3.5,0,4)).cut(hexprism(1.7321,1,5))
 add(f'M4 × 12 gear-side end-block screw {y}',solid(s).rotate((0,0,0),(1,0,0),180).translate((45,y,90.5)),'Fastener','output','steel')
core=solid(box(35,185,-10,10,106.5,126.5)).cut(cq.Solid.makeCylinder(2.1,152,cq.Vector(34,0,116.5),cq.Vector(1,0,0)))
for sign in [-1,1]:
 for lo,hi,w in [(7,11,3.1),(5,7,4.2)]:
  y0,y1=sorted([sign*lo,sign*hi]);core=core.cut(solid(box(34,186,y0,y1,116.5-w,116.5+w)))
  z0,z1=sorted([116.5+sign*lo,116.5+sign*hi]);core=core.cut(solid(box(34,186,-w,w,z0,z1)))
add('150 mm 2020 aluminium link',core,'Rotor','output','2020 aluminium','20 mm square / reference 6 mm T-slot profile; 150 mm stock between 220 mm joint centres. Confirm owned extrusion slot and T-nut dimensions.')
def tnut(x,motion,label):
 t=box(x-5,x+5,5,7,112.5,120.5).union(cq.Solid.makeCylinder(2.5,1,cq.Vector(x,7,116.5),cq.Vector(0,1,0)))
 t=solid(t).cut(cq.Solid.makeCylinder(2.1,6,cq.Vector(x,3,116.5),cq.Vector(0,1,0)))
 add(label,t,'Fastener',motion,'steel','M5 T-nut envelope for a 6 mm slot; actual owned profile must match.')
 s=cyl(2.5,-10,0).union(cyl(4.25,0,5)).cut(hexprism(2.3094,1,6))
 add(label+' screw M5 × 10',solid(s).rotate((0,0,0),(1,0,0),-90).translate((x,15,116.5)),'Fastener',motion,'steel')
for x in [45,60]:tnut(x,'output',f'Child-link M5 T-nut {x}')
for x in [-68,-56]:tnut(x,'fixed',f'Parent-link M5 T-nut {x}')
# Yaw-specific base uses the same purchased gearbox and keyed hub, without an imaginary shaft flange.
base_start=len(parts)
base=box(-165,75,-90,90,-105,-95)
for x in [-30,30]:
 for y in [-30,30]:
  base=drill(base,2.25,-106,-94,x,y);base=drill(base,3.5,-106,-101,x,y)
  post=cyl(5,-95,66);post=drill(post,1.65,-96,-87);post=drill(post,1.65,58,67)
  add(f'Base Ø10 × 161 M4 support post {x}/{y}',solid(post).translate((x,y,0)),'Fixed bracket',material='steel',note='Threaded both ends, 8 mm deep. Bolted to the structural plate, not the printed cover.')
  bolt(f'Base front-plate M4 × 12 screw {x}/{y}',x,y,72,12,4)
  s=cyl(2,-12,0).union(cyl(3.5,0,4)).cut(hexprism(1.7321,1,5))
  add(f'Base flush M4 × 12 screw {x}/{y}',solid(s).rotate((0,0,0),(1,0,0),180).translate((x,y,-101)),'Fastener',material='steel')
add('Base 240 × 180 × 10 structural plate',base,'Fixed bracket')
platform=cyl(35,90.5,96.5,6.25).union(box(-50,58,20,64,90.5,96.5))
for k in range(4):
 x,y=16*math.cos(math.pi/4+k*math.pi/2),16*math.sin(math.pi/4+k*math.pi/2)
 platform=drill(platform,1.7,89.5,97.5,x,y);bolt(f'Yaw hub-to-platform M3 × 16 screw {k}',x,y,96.5,16,3,'output')
 nut=solid(hexprism(3.1754,84.1,86.5)).cut(solid(cyl(1.5,83,88)))
 add(f'Yaw hub-to-platform M3 nut {k}',nut.translate((x,y,0)),'Fastener','output','steel')
for x in [-25,35]:
 for y in [42,54]:platform=drill(platform,2.75,89.5,97.5,x,y)
add('Yaw rotor platform',platform,'Rotor','output')
pedestal=box(-42,54,50,58,96.5,176).union(box(-42,54,36,60,96.5,102.5))
pedestal=pedestal.cut(box(-16.5,16.5,49,59,128.5,161.5))
for x in [-25,35]:
 for y in [42,54]:
  pedestal=drill(pedestal,2.75,95.5,103.5,x,y);bolt(f'Shoulder pedestal M5 × 20 foot screw {x}/{y}',x,y,102.5,20,5,'output')
  nut=solid(hexprism(4.6188,85.8,90.5)).cut(solid(cyl(2.5,84.8,91.5)))
  add(f'Shoulder pedestal M5 nut {x}/{y}',nut.translate((x,y,0)),'Fastener','output','steel')
for x in [-24,24]:
 for z in [135,155]:pedestal=solid(pedestal).cut(cq.Solid.makeCylinder(2.75,10,cq.Vector(x,49,z),cq.Vector(0,1,0)))
add('Machined shoulder pedestal with gearbox-yoke window',pedestal,'Rotor','output',note='Rotates with base yaw. Window clears the shoulder yoke boss. Four M5 foot fixings and four M5 yoke fixings; metal load path.')
for x in [-24,24]:
 for z in [135,155]:
  screw=cyl(2.5,-20,0).union(cyl(4.25,0,5)).cut(hexprism(2.3094,1,6))
  screw=solid(screw).rotate((0,0,0),(1,0,0),-90).translate((x,58,z))
  add(f'Shoulder-to-yoke M5 × 20 screw {x}/{z}',screw,'Fastener','output','steel')
  nut=solid(hexprism(4.6188,0,4.7)).cut(solid(cyl(2.5,-1,6)))
  nut=nut.rotate((0,0,0),(1,0,0),-90).translate((x,39.3,z))
  add(f'Shoulder-to-yoke M5 nut {x}/{z}',nut,'Fastener','output','steel')

for p in parts[base_start:]:p['role']='base'
# Role partitions let the yaw stage and supported arm joints reuse the purchased assembly correctly.
for p in parts:
 if 'role' in p:continue
 if p['category'] in ('Vendor','Shaft','Key'):p['role']='gearbox'
 elif p['name'] in ['Machined Ø8 keyed split-clamp hub','Output hub axial washer','M3 × 10 hub axial retaining screw','M3 × 12 keyed-hub clamp screw']:p['role']='coupler'
 elif p['name']=='Fixed front gearbox mounting cheek' or p['name'].startswith('M4 × 12 gearbox mounting screw'):p['role']='mount'
 elif p['name'].startswith('Parent-link'):p['role']='parent-link'
 else:p['role']='joint'

# Jaw drive: two shafts separated by a real 5-to-6 coupling, with 626 bearings and Ø6 guides.
tool_start=len(parts)
coupler=cyl(9.5,12,37)
coupler=drill(coupler,2.51,11,25);coupler=drill(coupler,3.01,25,38)
for z in [18,32]:coupler=solid(coupler).cut(cq.Solid.makeCylinder(1.25,8,cq.Vector(0,2,z),cq.Vector(0,1,0)))
add('Jaw 5-to-6 mm shaft coupling envelope',coupler,'Rotor','input',note='Ø19 × 25, 5.02/6.02 bores; shaft ends remain 4 mm apart. A matching metal coupling is required; not a vendor STEP.')
rod=cyl(3,28,46).union(cyl(4,46,176)).union(cyl(3,176,188)).union(cyl(5,176,177))
rod=solid(rod).cut(solid(cyl(3.1,185.1,185.8,2.85)))
add('Opposed TR8×2 screw with Ø6 journals',rod,'Shaft','input','steel','LH/RH TR8×2 sections ±5…65 mm; thread-major envelope only. Ø6 journals, Ø10 thrust shoulder and retaining-ring groove. Source a matched opposed-screw/nut kit or machine to a separate thread drawing.')
for side,z0 in [('left',38),('right',177)]:
 carrier=box(-38,38,-16,16,z0,z0+7);carrier=drill(carrier,6.25,z0-1,z0+8);carrier=drill(carrier,9.51,z0+1,z0+8)
 cap=box(-38,38,-16,16,z0+7,z0+8);cap=drill(cap,6.25,z0+6,z0+9)
 for x in [-20,20]:carrier=drill(carrier,3.1,z0-1,z0+8,x,0);cap=drill(cap,3.1,z0+6,z0+9,x,0)
 for x in [-33,33]:
  for y in [-10,10]:carrier=drill(carrier,1.7,z0-1,z0+8,x,y);cap=drill(cap,1.7,z0+6,z0+9,x,y)
 add('Jaw '+side+' bearing/guide carrier',carrier,'Fixed bracket',note='626 6×19×6 pocket, 1 mm outer-race lip, 12.5 mm inner-race relief; Ø6.2 guide sockets and four M3 rail-fixing holes.')
 add('Jaw '+side+' bearing retainer',cap,'Fixed bracket')
 add('Jaw '+side+' 626 bearing envelope',cyl(9.5,z0+1,z0+7,3),'Bearing',material='steel bearing')
for z0,z1 in [(177,178),(184,185)]:add(f'Jaw thrust washer {z0}',cyl(5,z0,z1,3.05),'Rotor','input','steel')
clip=solid(cyl(4.5,185.1,185.8,2.85)).cut(solid(box(-1,1,0,6,185,186)))
add('Jaw Ø6 journal retaining ring envelope',clip,'Fastener','input','spring steel','Nominal ring/groove envelope; select a compatible commercial clip before machining the groove.')
for p in parts[tool_start:]:p['role']='tool'
# Export separate source solids; motion groups remain distinct for the simulation.
OUT.mkdir(parents=True,exist_ok=True)
for mode,roles in [('supported-joint',{'gearbox','coupler','mount','joint','parent-link'}),('base-stage',{'gearbox','coupler','mount','base'}),('jaw-drive',{'tool'})]:
 assembly=cq.Assembly(name='MGL17_G50_'+mode.replace('-','_'))
 for data,(name,shape) in zip(parts,shapes):
  if data['role'] in roles:assembly.add(shape,name=name.replace(' ','_').replace('/','_').replace('—','-'))
 assembly.export(str(OUT/('mgl17-'+mode+'.step')))
manifest={'model':'MGL17-G50 supported joint','kind':'planetary','ratio':50,'efficiency':.8,'parts':parts,'interface':{'motor_shaft_diameter':5,'motor_shaft_length_range_mm':[21.5,25],'motor_mount_square_mm':31,'motor_register_mm':22,'case_length_mm':66,'case_max_diameter_mm':54,'output_shaft_diameter_mm':8,'output_shaft_projection_mm':21.5,'key_mm':[3,3,14],'front_register_diameter_mm':25,'front_mount_pcd_mm':35,'front_mount_thread':'4 × M4, 8 mm deep','joint_axis_plane_z_mm':116.5,'supported_bearing':'6801 / 12×21×5'},'source':{'drawing':'https://files.omc-stepperonline.com/MGL17-G50_Full_Datasheet.pdf','drawing_number':'A4194','revision':'0 / 2025-02-27','vendorStepImported':False,'note':'Vendor STEP requires login. Exterior reconstructed from drawing; undimensioned case seams and coupling recess not used as manufacture dimensions. Commercial gearbox is purchased, not fabricated from these meshes.'},'limits':{'maxPermissibleTorqueNm':10,'vendorMomentPermissibleNm':20,'radialN':300,'axialN':100,'inputRatedRpm':1000,'inputMaxRpm':2000,'backlashArcmin':45},'units':'mm','generatorSha256':hashlib.sha256(pathlib.Path(__file__).read_bytes()).hexdigest()}
(OUT/'mgl17-joint.json').write_text(json.dumps(manifest,separators=(',',':')))
(OUT/'mgl17-joint-bom.json').write_text(json.dumps([{k:p[k] for k in ['name','category','motion','material','description','volumeMm3','boundsMm']} for p in parts],indent=2))
print('Exported',len(parts),'separate valid solids')
