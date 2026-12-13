// Millimetres. Fit-study parts only; metal carries the arm and ballast loads.
// openscad -o camera-bracket.stl -D 'part="camera"' fit-parts.scad
part = "camera"; extrusion = 20; bolt_clear = 5.5; $fn=48;
module holes_x(spacing,diameter,height) {
  for(x=[-spacing/2,spacing/2]) translate([x,0,-1]) cylinder(d=diameter,h=height+2);
}
module camera() {
  difference() {
    union(){translate([-20,-15,0])cube([40,30,6]);translate([-9,-15,6])cube([18,6,45]);}
    holes_x(26,5.5,6);
    for(z=[20,40]) translate([0,-16,z]) rotate([-90,0,0]) cylinder(d=3.4,h=10);
  }
}
module saddle() {
  // Same 65 x 66 base, 50 x 54 M3 pattern and contact height as the native deck.
  // Print flat; trial keeper flex and motor clearance before loading the robot.
  land_top=24.25;
  difference(){
    translate([-32.5,-33,0])cube([65,66,4]);
    for(x=[-25,25])for(y=[-27,27])translate([x,y,-1])cylinder(d=3.4,h=6);
  }
  for(y=[14,-12])translate([-17.5,y-5,4])cube([35,10,land_top-4]);
  for(x=[-1,1])for(y=[-1,1]) {
    translate([x*26-2,y*20-3,4])cube([4,6,65]);
    translate([x*22-4,y*20-3,67])cube([8,6,4]);
  }
}
module profile_clip() {
  // Cable clip only, NOT a mast structural joint.
  difference(){translate([-18,-18,0])cube([36,36,8]);translate([-10.3,-10.3,-1])cube([20.6,20.6,10]);translate([9,-2,-1])cube([12,4,10]);}
  translate([-18,18,0])difference(){cube([36,10,8]);for(x=[8,28])translate([x,5,-1])cylinder(d=3.4,h=10);}
}
module soft_pad() {
  // 22 x 32 x 2 TPU pad; bond to a steel paddle, flush countersunk retention.
  difference(){
    cube([22,32,2]);
    for(x=[4,18])for(y=[5,27]){
      translate([x,y,-1])cylinder(d=2.4,h=4);
      translate([x,y,0.8])cylinder(d1=2.4,d2=4.6,h=1.21);
    }
  }
}
if(part=="camera")camera();
else if(part=="saddle")saddle();
else if(part=="clip")profile_clip();
else if(part=="soft-pad")soft_pad();
else assert(false,"part must be camera, saddle, clip, or soft-pad");
