// Fit-study fixtures for the integrated motor loader. Dimensions in mm.
// Print four box_corner parts and one motor_nest. Add compliant ESD-safe pads.
// Do not use printed plastic as the robot's load-bearing arm or gripper drive.
part = "motor_nest"; // [motor_nest,box_corner]
$fn=32;
module fixing_hole(x,y) {translate([x,y,-1]) cylinder(h=7,d=3.4);}
module motor_nest() {
  // The long motor axis runs along Y. End saddles leave both side faces open.
  difference() {
    union() {
      translate([-26,-10,0]) cube([52,56,4]);
      for (y=[6,32]) translate([-17.5,y-5,4]) cube([35,10,15.25]);
    }
    for (x=[-21,21]) for(y=[-5,41]) fixing_hole(x,y);
  }
}
module box_corner() {
  // Locate the outside of the native 184 x 108 mm mailer without clamping it.
  difference() {
    union() {
      translate([-8,-8,0]) cube([34,11,4]);
      translate([-8,-8,0]) cube([11,34,4]);
      translate([0,0,4]) cube([26,3,12]);
      translate([0,0,4]) cube([3,26,12]);
    }
    fixing_hole(18,-4);
    fixing_hole(-4,18);
  }
}
if (part=="box_corner") box_corner(); else motor_nest();
