"""Reusable CG58 cycloidal cartridge. mm, 19:1, dual 180-degree discs.
Geometry and kinematics prototype; no load rating. See README for interface.
"""
from dataclasses import dataclass,asdict
import cadquery as cq
import math,json,pathlib
@dataclass(frozen=True)
class GearboxConfig:
 ring_pins:int=20
 pin_circle_radius:float=24
 ring_pin_radius:float=1.5
 eccentricity:float=.7
 clearance:float=.08
 output_pins:int=6
 output_pitch_radius:float=14
 output_pin_radius:float=1.5
 body_radius:float=29
 output_radius:float=26
 output_register_radius:float=19
 nema_frame:int=17
 samples:int=760
 @property
 def ratio(self):return self.ring_pins-1
 def validate(self):
  fixed=(self.ring_pins,self.pin_circle_radius,self.ring_pin_radius,self.eccentricity,self.clearance,self.output_pins,self.output_pitch_radius,self.output_pin_radius,self.body_radius)
  if fixed!=(20,24,1.5,.7,.08,6,14,1.5,29):
   raise ValueError('CG58 v0.1 supports the validated 20-pin, 19:1 core only. Change the core in a separately validated design.')
  if self.nema_frame not in (14,17):raise ValueError('Supported motor frames are NEMA14 and NEMA17')
  if not (26<=self.output_radius<=52 and 19<=self.output_register_radius<=self.output_radius):raise ValueError('Output adapter radii are outside the supported envelope')
  if self.samples!=760:raise ValueError('Validated spline uses 760 construction points')

COLORS={'Housing':'#536c71','Discs':'#d6a155','Bearings':'#adbac4','Pins':'#a7b7bf','Input':'#bf7654','Output':'#7e9c86','Fasteners':'#879ba7'}
def shape(s):return s.val() if isinstance(s,cq.Workplane) else s
def cyl(r,z0,z1,bore=0,x=0,y=0):
 w=cq.Workplane('XY').circle(r)
 if bore:w=w.circle(bore)
 return w.extrude(z1-z0).translate((x,y,z0))
def profile(c,count=None):
 pts=[]
 for i in range(count or c.samples):
  t=2*math.pi*i/(count or c.samples);n=c.ring_pins;R=c.pin_circle_radius;e=c.eccentricity
  x=R*math.cos(t)-e*math.cos(n*t);y=R*math.sin(t)-e*math.sin(n*t)
  dx=-R*math.sin(t)+n*e*math.sin(n*t);dy=R*math.cos(t)-n*e*math.cos(n*t);norm=math.hypot(dx,dy);off=c.ring_pin_radius+c.clearance
  pts.append((x-off*dy/norm,y+off*dx/norm))
 return pts

def build(c=GearboxConfig()):
 c.validate();parts=[]
 def add(name,s,category,motion='fixed',phase=0,note='',explode=None):
  s=shape(s).clean();assert s.isValid() and len(s.Solids())==1,name
  parts.append(dict(name=name,shape=s,category=category,color=COLORS[category],motion=motion,phase=phase,description=note or name,explode=explode));return s
 plate=cyl(29,-24,-20,11)
 for k in range(4):
  a=k*math.pi/2;plate=plate.cut(cyl(1.5,-25,-19,x=27*math.cos(a),y=27*math.sin(a)))
 pitch=31 if c.nema_frame==17 else 26
 for x in [-pitch/2,pitch/2]:
  for y in [-pitch/2,pitch/2]:plate=plate.cut(cyl(1.5,-25,-19,x=x,y=y))
 add('Motor adapter plate',plate,'Housing',note=f'NEMA{c.nema_frame} front-face adapter, {pitch} mm square and Ø22 register; four M3 housing ties on Ø54 PCD, outside the motor body. Input datum z=-24 mm.')
 # Rear flange accommodates either 26 or 31 mm NEMA bolt square via adapter pattern.
 rear=cyl(29,-20,-18,5.8)
 for k in range(c.ring_pins):
  a=k*2*math.pi/c.ring_pins;rear=rear.cut(cyl(c.ring_pin_radius,-21,-17,x=24*math.cos(a),y=24*math.sin(a)))
 for k in range(4):
  a=k*math.pi/2;rear=rear.cut(cyl(1.5,-21,-17,x=27*math.cos(a),y=27*math.sin(a)))
 for x in [-pitch/2,pitch/2]:
  for y in [-pitch/2,pitch/2]:rear=rear.cut(cyl(2.6,-20,-18,x=x,y=y))
 add('Rear mounting plate',rear,'Housing',note='Ø58 mm rear seat, Ø11.6 mm input relief; fixed to the robot motor flange by adapter. Rear datum z=-20 mm.')
 housing=cyl(29,-18,-6,27)
 for k in range(4):
  a=k*math.pi/2;housing=housing.cut(cyl(1.5,-19,-5,x=27*math.cos(a),y=27*math.sin(a)))
 add('Ring housing',housing,'Housing',note='Ø58 outside, Ø54 inside, 12 mm long. Pin reaction loads close through the two end plates.')
 front=cyl(29,-6,-4,17.5).union(cyl(29,-4,0,23.5)).union(cyl(26,0,3,23.5))
 # pin-end sockets only enter the rear 2 mm shoulder
 for k in range(c.ring_pins):
  a=k*2*math.pi/c.ring_pins;front=front.cut(cyl(c.ring_pin_radius,-7,-4,x=24*math.cos(a),y=24*math.sin(a)))
 for k in range(4):
  a=k*math.pi/2;front=front.cut(cyl(1.5,-7,1,x=27*math.cos(a),y=27*math.sin(a)))
 for k in range(4):
  a=k*math.pi/2;front=front.cut(cyl(2.5,0,4,x=27*math.cos(a),y=27*math.sin(a)))
 add('Front bearing carrier',front,'Housing',note='47 mm output-bearing seat; Ø52 front nose ends at z=3 mm. Peripheral Ø3 sockets capture ring-pin ends.')
 add('6807 output bearing',cyl(23.5,-4,3,17.5),'Bearings',note='Standard 6807 envelope: 35 × 47 × 7 mm. Bearing modeled as one annulus; race and ball detail omitted.')
 for k in range(c.ring_pins):
  a=k*2*math.pi/c.ring_pins
  add(f'Ring pin {k+1:02}',cyl(c.ring_pin_radius,-20,-4,x=c.pin_circle_radius*math.cos(a),y=c.pin_circle_radius*math.sin(a)),'Pins',note='Fixed Ø3 × 16 mm pin on Ø48 mm PCD. Both ends seat in plates. Roller contact is idealized; lubrication and wear require testing.')
 for side,(z0,z1,phase) in enumerate([(-18,-13,0),(-12,-7,math.pi)]):
  # Explicitly independent eccentric bushings enable sequential axial disassembly.
  x=c.eccentricity*math.cos(phase);y=c.eccentricity*math.sin(phase)
  cam=cyl(5,z0,z1,x=x,y=y).cut(cyl(2.5,z0-1,z1+1))
  # A radial M2 grub screw on the thick wall clamps the input shaft.
  direction=1 if side==0 else -1
  screw=cq.Solid.makeCylinder(1,3.2,cq.Vector(direction*2.5,0,(z0+z1)/2),cq.Vector(direction,0,0)).intersect(shape(cam))
  cam=shape(cam).cut(screw)
  add(f'Eccentric bushing {side+1}',cam,'Input','input',phase,'Ø10 journal, Ø5 input bore, 0.7 mm eccentricity. Opposed journals. Grub screws fitted before pressing on bearings.')
  add(f'Eccentric clamp screw {side+1}',screw,'Fasteners','input',phase,'M2 flush grub-screw envelope, threads/socket suppressed. Tightening and shaft flat engagement need prototype verification.')
  add(f'6800 eccentric bearing {side+1}',cyl(9.5,z0,z1,5,x,y),'Bearings','orbit',phase,'Standard 6800 envelope: 10 × 19 × 5 mm. Orbits with the eccentric journal; annular bearing envelope.')
  pts=profile(c);edge=cq.Edge.makeSpline([cq.Vector(a,b,0) for a,b in pts],periodic=True);wire=cq.Wire.assembleEdges([edge]);disc=cq.Workplane('XY').add(wire).toPending().extrude(z1-z0-.4).translate((0,0,z0+.2))
  disc=disc.cut(cyl(9.5,z0-1,z1+1))
  for k in range(c.output_pins):
   a=k*2*math.pi/c.output_pins;disc=disc.cut(cyl(c.output_pin_radius+c.eccentricity+c.clearance,z0-1,z1+1,x=c.output_pitch_radius*math.cos(a),y=c.output_pitch_radius*math.sin(a)))
  disc=disc.rotate((0,0,0),(0,0,1),math.degrees(phase)).translate((x,y,0))
  add(f'Cycloidal disc {side+1}',disc,'Discs','disc',phase,f'{c.ratio} lobes, {c.ring_pins} ring pins; 4.6 mm thick with 0.2 mm axial relief per face. Opposed eccentric phase. Profile uses an inward normal offset with {c.clearance} mm nominal radial clearance.')
 output=cyl(17.5,-6,3.25,5.8).union(cyl(c.output_radius,3.25,10,5.8)).union(cyl(c.output_register_radius,10,16,5.8))
 for k in range(c.output_pins):
  a=k*2*math.pi/c.output_pins;output=output.cut(cyl(c.output_pin_radius,-7,3,x=c.output_pitch_radius*math.cos(a),y=c.output_pitch_radius*math.sin(a)))
 # output mounting bolt square: 22.627 mm = 32 mm PCD, four M4 holes
 for k in range(4):
  a=math.pi/4+k*math.pi/2;output=output.cut(cyl(2,10,17,x=16*math.cos(a),y=16*math.sin(a)))
 add('Output carrier and flange',output,'Output','output',note=f'35 mm bearing journal, Ø{2*c.output_radius:g} mm flange, Ø{2*c.output_register_radius:g} mm register. Four Ø4 fixing holes on 32 mm PCD. Output angle = -input angle / 19.')
 for k in range(c.output_pins):
  a=k*2*math.pi/c.output_pins
  add(f'Output pin {k+1}',cyl(c.output_pin_radius,-18,3,x=c.output_pitch_radius*math.cos(a),y=c.output_pitch_radius*math.sin(a)),'Output','output',note='Ø3 × 21 mm pin on Ø28 mm PCD. Disc hole radius = pin radius + eccentricity + clearance. Press-fit/retention must be selected in fabrication.')
 for k in range(4):
  a=k*math.pi/2;x=27*math.cos(a);y=27*math.sin(a)
  add(f'Housing tie screw {k+1}',cyl(1.5,-24,0,x=x,y=y).union(cyl(2.5,0,2,x=x,y=y)),'Fasteners',note='M3 tie screw through rear, ring and front plate; threads suppressed. Captured screw envelope.')
 return parts

def export(directory,c=GearboxConfig()):
 d=pathlib.Path(directory);d.mkdir(parents=True,exist_ok=True);ps=build(c);ass=cq.Assembly(name='CG58_19_to_1');data=[]
 for p in ps:
  s=p['shape'];v,f=s.tessellate(.15,.10);j={k:v for k,v in p.items() if k!='shape'};j.update(vertices=[round(k,5) for vv in v for k in vv.toTuple()],indices=[k for ff in f for k in ff],center=list(s.Center().toTuple()));data.append(j);ass.add(s,name=p['name'].replace(' ','_'),color=cq.Color(p['color']))
 ass.export(str(d/'gearbox.step'));(d/'gearbox.json').write_text(json.dumps(dict(config=asdict(c),ratio=c.ratio,parts=data,interface=dict(body_diameter=58,fastener_envelope_diameter=59,rear_z=-24,front_fixed_z=3,output_face_z=16,output_register_diameter=38,output_bolt_pcd=32,motor_shaft_diameter=5)),separators=(',',':')))
 (d/'cycloidal.py').write_bytes(pathlib.Path(__file__).read_bytes())
 print('Exported',len(ps),'parts',flush=True)
 return ps
if __name__=='__main__':
 import sys;export(sys.argv[1] if len(sys.argv)>1 else 'dist')
