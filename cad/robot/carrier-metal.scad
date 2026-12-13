// 2D metal cut/drill patterns in mm. NOT 3D printable structural brackets.
// Coordinates match order-platform.ts: horizontal x/z, flange -z/(y-deck).
// Example: openscad -o deck.dxf -D 'part="deck"' carrier-metal.scad
part="deck"; $fn=48;
module deck() {
  difference() {
    polygon([[-280,-140],[-73,-140],[-73,135],[-20,135],[-20,255],[-280,255]]);
    for(p=[[-155,210],[-230,210],[-230,120]])
      for(x=[-25,25])for(z=[-27,27])translate(p+[x,z])circle(d=3.4);
    for(x=[-235,-115])for(z=[16,64])translate([x,z])circle(d=5.5);
  }
}
module flange() {
  difference() {
    polygon([[0,-160],[-80,-160],[-80,-4],[0,-4]]);
    for(z=[10,70])for(y=[-35,-135])translate([-z,y])circle(d=5.5);
  }
}
module rib(){polygon([[-73,-4],[-265,-4],[-73,-154]]);}
module lip(){difference(){translate([-265,-12])square([192,24]);for(x=[-235,-115])translate([x,0])circle(d=5.5);}}
if(part=="deck")deck(); // 1 x 4 mm aluminium
else if(part=="flange")flange(); // 1 x 8 mm aluminium
else if(part=="rib")rib(); // 2 x 4 mm aluminium
else if(part=="lip")lip(); // 2 x 4 mm aluminium
else assert(false,"part must be deck, flange, rib or lip");
// Jig-weld flange/ribs/lips with ribs at z=2,78; lips centred z=16,64.
// Weld allowance / distortion compensation must be agreed with the fabricator.
