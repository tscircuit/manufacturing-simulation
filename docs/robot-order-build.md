# Order robot: direct carton grip and 2020 frame fit study

The native Robot assistance Cosmos page runs up to three remaining orders from
its selected starting point in the integrated line's Shopify queue. It collects
1–3 tested, colour-matched motors, picks an open carton directly from the bench,
loads the matching TPU insert pair and motors, and leaves the packed box directly
on the handoff bench. The original room, human, tables, completed motor assets,
mailers, inserts, order data and UI remain in use. Completed boxes stay put while
the robot continues. No scene reset occurs between orders and no order is marked
shipped or FedEx-labelled.

## Direct box gripping

The screw gripper opens to **200 mm** for the mailer's **184 mm length**. The jaw
pads contact its two end walls. This leaves the hinged lid free of the guide
shafts. Empty cartons are gripped 40 mm above their base and 30 mm toward their
front edge; a filled, closed carton is gripped at its centre for balanced lifting.
Both use 22 × 32 mm compliant pads bonded to metal backing paddles. An 8 mm relief
above each paddle keeps the upper finger stem clear of the lid edges. The 270 mm
frame, 262 mm guides and geared screw drive are reference geometry, with bearings
and a metal backbone carrying the loads. The jaws move at a limited opening speed.

Loose open boxes sit on the tabletop. There are no forks, reusable pickup bases,
box stands or slotted input/output nests. Three boxes are staged for the example
queue, with the next one chosen from the remaining stock. The empty box goes
straight to the working position. A filled box rests on the lined rear area of the same carrying deck used by the
three motor saddles. The jaws lift it off and place it directly on the handoff bench.

The open lid folds fully back before loading, giving the wide hand room to work.
For each TPU half, the jaws register the part in the box mouth, open above the
carton rim, let the insert settle, then close and press its top to confirm seating.
This keeps thick side fingers out of the narrow gap between insert and carton.
The lid then closes by fingertip contact. Settling, insertion and folding are
kinematic fit-study motions: reliable cardboard tabs, friction and compliant TPU
behaviour require physical trials. The simulation does not prove automatic tuck
closure or grasp-force control.

## Grip force and print parts

Empty cartons need a gentle force setting. Filled cartons need adequate friction
without panel collapse. For illustration, a 2.5 kg load, friction coefficient 0.5
and a factor of two require about **49 N normal force per jaw**. On a 22 × 32 mm
pad that is roughly 70 kPa average pressure. These are sizing assumptions, not a
carton rating. Test the actual cardboard, filled insert, printed pad and humidity;
use measured force or spring deflection feedback and a slip check. Jaw position
alone does not establish a secure grip. The filled insert can support the walls,
but that support is not assumed to make arbitrary corrugated boxes crush-proof.

The soft pad is an initial TPU print coupon. Bond it to a metal backing paddle;
flush countersunk retention screws must not protrude into the cardboard. Keep
motor contact centred on the 40 mm metal body, clear of the rear electronics.
The reduced-size finger paddles fit that contact patch as well as the box walls.
Long gripper members and force-bearing finger stems remain metal; cosmetic frame
covers can be split to fit the printer. The exact gearbox and force sensors are
not selected, so this is not a released gripper fabrication drawing.

## Minimal motion and carrying

Adjacent reachable motors use one assembly dock. Every order uses one packing
stop for box pickup, both TPU halves, motor loading and lid closure. The robot
parks at the handoff bench after the last order and backs away only for another
trip. Two 230 mm links provide 460 mm planar reach; 470 mm floor clearance covers
the folded arm during turns. Targets still have to fit the actual arm workspace.

Motor carrying height is computed from the completed assembly and free cable-loop
lower envelope, the local fixture top and a nominal 10 mm clearance. Motor moves
do not return to the high Z travel pose between parts. The wider hand uses 16 mm
fingertip depth in clearance checks. Higher motion remains for large cartons and
chassis travel. The rear camera is shifted slightly inboard to clear the new hand.
The box area is behind the motor saddles, on the same deck surface. There is no
raised box table, standoff frame or separate shelf. Its lower pickup and release
poses are used by the actual scenario.

Stock preparation stays outside the cycle: tested motors in colour-separated
racks, erected mailers with a booklet in the lid pocket, and TPU halves stacked in
queue order. Camera-based stock recognition, force feedback, slip detection and
shared-lab navigation still require implementation. Missing stock and an occupied
handoff position stop the scripted run with its current payload retained.

## Robot structure

Four fixed 125 mm wheels use two independent geared side drives, with a belt on
each side linking front and rear hubs. There are no deployable feet. The battery,
drive motors and bolted ballast are low in the base. The mast uses four 2020
profiles, with metal tie plates, gussets, linear-rail backing and two blocks per
rail. A screw and brake lift the entire arm. The two 230 mm links each contain a
170 mm extrusion core and bearing-supported metal joint adapters. Printed parts
do not carry the joint bearings or primary torque loads. The close camera remains
on the fixed side of the wrist; the tool cartridge uses dowels and captive bolts.

## One-level carrying deck and removable mount

A continuous **4 mm aluminium L-cut sheet** carries both payload areas. Its outer
rectangle is 260 × 395 mm; the inner relief clears the mast and moving carriage.
The rear 140 × 200 mm removable non-slip mat is just 1 mm thick. No fastener head
stands above the deck under that mat: the four M5 deck screws are countersunk.
The three saddle bases bolt directly onto the same sheet with twelve M3 screws.
Each 65 × 66 × 4 mm printed base uses a 50 × 54 mm hole pattern. Its contact lands
finish 24.25 mm above the deck and meet the motor end caps, without a floating gap.
The keeper stems grow from that base rather than from an unsupported position.

The load path is sheet → two 4 mm triangular aluminium ribs and return lips →
8 mm flange → four M5 T-slot fasteners → both left fixed 2020 mast profiles →
chassis. The flange meets the mast's nominal **x = −65 mm outer face**; it does not
attach to the Z carriage, guide rail, plastic cover or a floating backplate.
The flange is 80 × 156 mm, with a **60 × 100 mm** four-hole pattern matching the
60 mm profile spacing. Rib plates sit at the flange edges, leaving the bolt heads
and a straight 4 mm Allen-key approach clear between them. This metal bracket is
jig-welded by a fabricator; it is not printed and is not represented as loose
unconnected plates. Weld beads/allowances must be detailed by the fabricator.

`cad/robot/carrier-metal.scad` provides matching 2D deck, flange, rib and lip
cut/drill patterns. Deck = 4 mm, flange = 8 mm, ribs/lips = 4 mm aluminium. There
are two ribs and two lips. Cut Ø5.5 deck pilot holes, then machine 90° countersinks
to Ø10.4 at the four deck-to-bracket screws. Keep the top flush or slightly recessed;
do not countersink the mast flange or the rib lips. Cut patterns do not specify
weld shrinkage, weld strength, edge finishing or a payload rating.

Assembly: jig-weld and square the bracket first; insert four compatible M5 slot
nuts in the two left fixed profiles; loosely fit four **M5 × 14 socket screws**
through 1 mm washers and the 8 mm flange; set height with a gauge and tighten.
Then fit the deck with four **M5 × 16 countersunk screws** through its sheet and
rib lips into captive metal nuts. Fit each printed saddle with four **M3 × 12**
through screws and locknuts from above, then lay in the removable mat. The deck
lifts off without dismantling the arm; the bracket is removable with four screws.
Check actual screw projection, T-nut thread depth and the owned profile slot before
ordering hardware. Use the pattern at 100% for a paper/cheap sheet trial before
cutting metal. Nominal fit and motion clearance are checked in software; this is
not a claim that the unmeasured physical extrusions already fit perfectly.

## Initial cut and purchased-part schedule

Dimensions below are millimetres. These are layout envelopes, **not released
fabrication drawings**. Rail mounting and gearbox hole patterns depend on the
selected purchased parts. Do not drill them from a generic mesh.

| Item | Quantity | First fit-study size / requirement |
| --- | ---: | --- |
| 2020 mast profile | 4 | `table_height + 480 − 270`; 1,276.8 for repo bench, 930 for a 720 desk |
| 2020 arm core | 2 | 170 cut length; 230 pivot spacing including metal adapters |
| Mast tie plates | 8 | 40 × 90 × 4 steel; paired-profile bracing |
| Base mounting plate | 1 | 402 × 432 × 4 steel, skeleton/cutouts to be designed |
| Mast foot gussets | 4 | 4 mm steel triangles, two planes per side |
| Guide rails / blocks | 2 / 4 | 410 rail length reference; 120 vertical block separation |
| Z screw | 1 | 455 active span reference, 4 mm lead; bearing ends add length |
| Shoulder / elbow drives | 2 | Bearing-supported geared outputs; size to payload and inertia |
| Wrist drive | 1 | Bearing-supported yaw output with cable travel limits |
| Jaw drive | 1 | Geared opposed LH/RH screw, two steel guides; 200 mm opening |
| Base drive | 2 | 24 V geared DC reference, encoder and braking capability |
| Wheels / belt trains | 4 / 2 | 125 × 30 wheel reference; 320 axle spacing |
| Carrying deck | 1 | 4 mm aluminium L-cut sheet, 260 × 395 outer envelope |
| Carrier bracket | 1 | 8 mm flange, two 4 mm triangular ribs and two 4 mm return lips, jig-welded |
| Box mat | 1 | Removable 140 × 200 × 1 non-slip liner on the same deck |
| Jaw contact pads | 2 | TPU, 22 × 32 × 2 mm, on relieved steel finger paddles |
| Jaw guide shafts | 2 | Ø6 × 262 mm reference; verify bearing/end machining |
| Fixed ballast | selected by test | 280 × 220 × 8 steel is about 3.87 kg; bolt into a covered bay |

The user owns 2020 profile. Its slot standard remains unmeasured: 20 mm external
size does not identify slot-5/slot-6 compatibility. Verify the actual slot and
T-nut before buying hardware. [80/20's 20-2020 manufacturer page](https://8020.net/20-2020.html)
confirms a four-slot 20 × 20 profile; it is a reference, not proof the owned rail
uses that vendor's nuts. No interchangeable fastener assumption is made.

The native repo has 1,066.8 mm benches. This revision keeps that field unchanged.
The requested real desks are 720 mm high: shorten the mast by 346.8 mm and translate
rail, screw, tray and arm working heights down by that amount. Recheck actual desk
edge, underside and knee clearance in the physical layout before cutting.

## Fasteners and assembly

| Joint | Proposed stack, subject to purchased drawing |
| --- | --- |
| 2020 + 4 mm metal plate | M5 × 10, 1 mm washer, compatible T-nut: about 5 mm engagement |
| 2020 + 6 mm adapter | M5 × 12, 1 mm washer, compatible T-nut: about 5 mm engagement |
| Rail to metal backing | M3; choose length from rail head recess and backing thread depth |
| MGN-style block to 6 mm carriage | M3 × 6 with 3 mm counterbore leaves ~3 mm engagement; verify exact block |
| Modular tool flange | Four M4 × 16 through 8 mm removable plate + 0.8 washer, ~7.2 mm engagement into fixed plate |
| Tool location | Two 4 mm dowels, one round locator plus one relieved locator to avoid overconstraint |
| Steel fingers | Two M3 per finger, metal jaw carriage; verify edge distances and pin strength |
| Ballast | Four M6 through bolts, washers and locknuts; captive cassette, no loose fill |

Assembly sequence: build the steel base and wheel-bearing mounts; align independent
side drives and belt guards; bolt ballast low with access to the retaining nuts;
fit the four-profile mast and gussets; square metal rail backing plates; align rails
before fitting the screw and floating/end bearing arrangement; fit carriage and
mechanical stops; add geared shoulder/elbow bearing modules; align tool dowels and
bolts; install the rigid finger paddles, camera and guarded cable chain; fit the
removable carrier bracket, single deck and motor saddles. Keep battery, fuse and emergency stop accessible. Use manufacturer
torque specifications for the selected bolts and slot nuts. The rendered bolt heads
indicate joint intent, not a complete drilled-hole manufacturing model.

## Printing first

`cad/robot/fit-parts.scad` supplies parametric camera bracket, motor saddle, 2020
cable clip and soft jaw pad. All four fit within a nominal 220 × 220 bed; printer volume is still
unknown. Dimensions are millimetres. Export each with:

```
openscad -o camera.stl -D 'part="camera"' cad/robot/fit-parts.scad
openscad -o saddle.stl -D 'part="saddle"' cad/robot/fit-parts.scad
openscad -o clip.stl -D 'part="clip"' cad/robot/fit-parts.scad
openscad -o soft-pad.stl -D 'part="soft-pad"' cad/robot/fit-parts.scad
```

Print flat bases down. Start PETG fit parts with 4–5 walls and 0.2 mm layers; check
actual hole and rail fit on coupons before a full set. These are not structural
arm parts. Use TPU only for replaceable pads / appropriate insert geometry; keeper
flexures need fatigue and retention testing. Carrier plates and load-bearing robot
joints stay metal. Split cosmetic covers into bed-sized panels with bolted seams.
The simple motor saddles need tuning against the real completed assembly and its
cable loop. These files are initial coupons, not the production TPU packaging CAD.

## Loads and open engineering work

Three motor assemblies plus packaging have a provisional
2.5 kg payload allowance. Weigh the completed assemblies and packaging before drive
selection. At 460 mm horizontal reach that allowance alone is 11.3 N·m; allowing a factor of two plus link
mass suggests starting **above 30 N·m output capacity** for joint selection, with a
separate bearing moment rating and dynamic calculation. A raw NEMA17 stepper or the
linked small controller board is not established as sufficient. Screw efficiency,
thermal duty, supply voltage and controller current must be checked from datasheets.

For illustration only, 15 kg of base mass centred over a 185 mm half-track supplies
27.2 N·m static restoring moment about a side wheel contact line. That is not a
stability rating: the tall mast, offset tray, arm, battery, floor slope and braking
all shift the centre of mass. Measure all masses and prove worst-case tip margin,
wheel traction and emergency stopping with a restrained test rig. The simulation
checks kinematic motion and payload ownership, not force, friction, vision, grasp
force, human detection or functional safety. Unattended shared-lab operation needs
those systems implemented and validated.

## Circuitry and electronics mounting

Keep the linked [CM4 carrier](https://tscircuit.com/MustafaMulla29/usb-pd-cm4-carrier#files)
and [abse RP2354B module](https://tscircuit.com/abse/rp2354b-s3-module#files)
in a removable ventilated electronics tray above the low battery bay, with USB-C
strain relief and service access. The repo already models the completed product's
[RP2040 motor controller](https://tscircuit.com/imrishabh18/rp2040-motor-controller#files)
at 42.3 × 42.32 mm. That is the **product's** board, not evidence it can drive a
30 N·m robot joint or a 24 V wheel gearmotor. Robot drive electronics need a separate
current, voltage, braking and connector review. Exact carrier/module mounting-hole
coordinates have not been incorporated into drill drawings yet. Use an adjustable
metal-backed mounting tray with insulating standoffs after measuring those boards;
do not print guessed hole patterns. A second carrier connected over USB-C needs
power-role and USB-host compatibility verification before the enclosure grows.
