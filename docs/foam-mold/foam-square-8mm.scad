// Two-piece PETG mold for a flat RF foam test sample. Dimensions in millimeters.
// Select "tray" or "lid" to export one print; "print_pair" places both on Z=0.
part = "print_pair"; // [print_pair,tray,lid,closed,exploded]
sample_side = 76.2;  // Width at the floor of the tray
sample_depth = 8.0;  // Separation between casting faces
draft_deg = 1.5;     // Outward wall draft
flange = 13.0;
floor_thickness = 6.0;
lid_thickness = 7.2;

$fn = 56;
eps = 0.02;
rim_z = floor_thickness + sample_depth;
opening = sample_side + 2 * sample_depth * tan(draft_deg);
body = sample_side + 2 * flange;
pin_xy = sample_side / 2 + 6.8;
pin_dia = 5.6;
pin_height = 3.8;
socket_dia = 6.4;
vent_width = 4.0;
vent_depth = 1.4;
overflow_width = 10.0;
overflow_depth = 2.6;
tab_extension = 9;
vent_offset = sample_side / 2 - 3.5;
assert(sample_depth > overflow_depth && sample_side >= 40);
assert(body / 2 - pin_xy >= socket_dia/2 + 2);
assert(pin_xy - socket_dia/2 > opening/2);
assert(lid_thickness > pin_height && floor_thickness >= 2);

module rounded_rectangle(w, h, r) {
    offset(r = r) square([w - 2*r, h - 2*r], center = true);
}

module four_pins() {
    for (x = [-pin_xy, pin_xy], y = [-pin_xy, pin_xy])
        translate([x, y, 0]) children();
}

module cavity() {
    // Extend above the rim so that the cavity opens cleanly in the STL.
    top = opening + 2*eps*tan(draft_deg);
    translate([0, 0, floor_thickness])
        linear_extrude(height = sample_depth + eps, scale = top/sample_side)
            square(sample_side, center = true);
}

// A straight groove through the rim, open to atmosphere even with the lid down.
module gate(angle, offset_along_edge, width, depth) {
    rotate([0, 0, angle])
        translate([sample_side/2 - eps, offset_along_edge-width/2, rim_z-depth])
            cube([flange + 2*eps, width, depth + eps]);
}

module tray() {
    union() {
        difference() {
            linear_extrude(height = rim_z) rounded_rectangle(body, body, 4);
            cavity();
            for (a = [0, 90, 180, 270], v = [-vent_offset, vent_offset])
                gate(a, v, vent_width, vent_depth);
            // Offset the large overflow to clear the lid tab on the +Y edge.
            gate(90, -sample_side/4, overflow_width, overflow_depth);
        }
        four_pins() translate([0, 0, rim_z-eps])
            cylinder(h = pin_height+eps, d1 = pin_dia, d2 = 4.4);
    }
}

module lid_outline() {
    union() {
        rounded_rectangle(body, body, 4);
        for (side = [-1, 1])
            translate([0, side*(body/2 + tab_extension/2 - 1), 0])
                rounded_rectangle(22, tab_extension + 2, 3);
    }
}

module lid() {
    difference() {
        linear_extrude(height = lid_thickness) lid_outline();
        four_pins() {
            translate([0, 0, -eps]) cylinder(h = lid_thickness + 2*eps, d = socket_dia);
            // Chamfer each end so the smoother side can face the foam.
            translate([0, 0, -eps]) cylinder(h = 0.6+eps, d1 = socket_dia+1.2, d2 = socket_dia);
            translate([0, 0, lid_thickness-0.6])
                cylinder(h = 0.6+eps, d1 = socket_dia, d2 = socket_dia+1.2);
        }
    }
}

if (part == "tray") tray();
else if (part == "lid") lid();
else if (part == "print_pair") {
    translate([-(body+10)/2, 0, 0]) tray();
    translate([(body+10)/2, 0, 0]) lid();
} else if (part == "exploded" || part == "closed") {
    color("#197571") tray();
    translate([0, 0, rim_z+(part == "exploded" ? 24 : 0)]) color("#97bcb1") lid();
} else assert(false, "Unknown part");
