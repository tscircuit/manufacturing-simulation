"""Nominal OCC fit and swept joint checks; no strength or manufacturing qualification."""
import importlib.util,pathlib,math,json
p=pathlib.Path(__file__).with_name('build_mgl17_joint.py');spec=importlib.util.spec_from_file_location('mgl_joint',p);g=importlib.util.module_from_spec(spec);spec.loader.exec_module(g)
shapes={name:s for name,s in g.shapes};records={d['name']:d for d in g.parts}
def overlap(a,b):
 aa,bb=a.BoundingBox(),b.BoundingBox()
 if any(min(getattr(aa,k+'max'),getattr(bb,k+'max'))-max(getattr(aa,k+'min'),getattr(bb,k+'min'))<1e-6 for k in ['x','y','z']):return 0
 return a.intersect(b).Volume()
# Threaded fastener pilots intentionally intersect their screws. Check the actual rigid fits separately.
checks=[];errors=[]
for mode,roles,angles in [('supported-joint',{'gearbox','coupler','mount','joint'},[-130,-110,-90,-45,0,45,90,120]),('base-stage',{'gearbox','coupler','mount','base'},[-175,-90,0,90,175]),('jaw-drive',{'tool'},[0,90,180])]:
 parts=[d for d in g.parts if d['role'] in roles and d['category']!='Fastener']
 for angle in angles:
  transformed={d['name']:(shapes[d['name']].rotate((0,0,0),(0,0,1),angle) if d['motion']==('input' if mode=='jaw-drive' else 'output') else shapes[d['name']]) for d in parts}
  for i,a in enumerate(parts):
   for b in parts[i+1:]:
    if angle!=0 and a['motion']==b['motion']:continue
    volume=overlap(transformed[a['name']],transformed[b['name']])
    if volume>.05:errors.append(dict(mode=mode,angle=angle,a=a['name'],b=b['name'],overlapMm3=volume))
  checks.append(dict(mode=mode,angle=angle))
report={'solids':len(g.parts),'allSingleValidSolids':all(s.isValid() and len(s.Solids())==1 for _,s in g.shapes),'poseChecks':checks,'unintendedIntersections':errors,'scope':'Nominal OCC rigid intersections, 0.05 mm3 threshold, sampled poses. Fastener/thread-pilot engagement excluded. Commercial gearbox represented by an external drawing envelope. No robot load/strength, continuous sweep or printer-fit certification.'}
(g.OUT/'mgl17-fit-checks.json').write_text(json.dumps(report,indent=2))
print('INTERSECTIONS',json.dumps(errors));assert not errors
