# Desktop packing robot — D02 CAD integration

![Desktop robot with its modular screw claw](images/desktop-robot-packing.png)

Open **desktop-robot** in the repository's Cosmos list, or `?line=desktop`
in its ordinary app. It uses the existing manufacturing viewer, controls,
timing panel, camera controls, human, room, benches and finished-product assets.
The base sits at the shared ends of the original packing and shipping benches:
the arm reaches across their 50 mm gap, not across their 1.88 m centre spacing.
The original table layout and mobile robot fixture remain available.

## Packing and stacking scenario

Selecting an order stages that order and up to two successors. Before the run,
1–3 erected, open mailers, tested motors and recipe-ordered stacks of matching
TPU halves are placed within reach. Each order's inserts are the original
one-, two- or three-motor models, rather than an interchangeable generic block.

The robot picks the empty box, places it against the filling stop, picks the
matching lower TPU insert, loads the specified colour/count of motors, and
fits the matching upper TPU. It guides the pre-creased lid through a contact
arc to its closed position, then grips the sidewalls and places the mailer
on the neighbouring shipping bench. Successive closed boxes form one aligned
stack, limited to three. The original shipping bench remains the location
for subsequent shipping-carton packing and labels; those later operations
are not simulated by this desktop cell.

Transfers use payload bounds, rim/stack heights and 25 mm nominal clearance.
The chassis remains fixed. Movements crossing the fixed base use a raised
side detour; ordinary nearby transfers do not use that raised plane. Simulation
seconds are illustrative, not measured throughput. Stock is finite and staged;
the camera is not being claimed to perceive or sort a random pile.

Native motor-cable tubes are stored in world coordinates. The desktop scene
now redraws them after moving motors and updates their visibility from the
motor hierarchy, fixing stale floating loops at their former rack positions.

## Real CAD sources and mounting

**Inspect CAD (remove service covers)** reveals the actual imported assets.
Normal viewing keeps electronics covered.

![Real gearboxes, motor controllers and PD motherboard in inspection mode](images/desktop-robot-internals.png) Models load before the motion starts;
a load failure is displayed instead of silently substituting placeholder boxes.
CAD assets are hosted with the simulation, so viewing does not depend on a
runtime request to tscircuit or a third-party model CDN.

| Asset | Pinned source and use |
| --- | --- |
| [CG58 gearbox](https://github.com/tscircuit/cycloidal-gearbox) | Commit `f1f78083a08e7d6edf00f7880cc14585f61f38cb`, NEMA17 configuration. All 44 source solids retained for each of J1 yaw, J2 shoulder and J3 elbow. **19:1**, 20 ring pins and opposed 19-lobe discs. Internal motion uses the source input/orbit/output relationship. |
| NEMA17 motor | [Published tscircuit family CAD](https://github.com/tscircuit/core/blob/c896d046e117c8626ca0334bfcbf381ae7e24bc2/tests/assembly/fixtures/nema17-body40.glb.gz): 42.3 mm face, 40 mm body, 31 mm mounting pitch, Ø5 × 24 mm shaft. Five copies: three reduced joints, direct wrist yaw and jaw screw. This is not a measurement of the lab's unidentified motor model. |
| [RP2040 motor controller](https://tscircuit.com/imrishabh18/rp2040-motor-controller#files) | Published `circuit.json` release `80ef730e-0cf7-4fc8-bb3c-a308b3a2e830`, v1.0.58; referenced component meshes and board outline, not the older hand-built factory PCB approximation. Each board sits behind its motor inside a service cap. |
| [USB-PD CM4 motherboard](https://tscircuit.com/MustafaMulla29/usb-pd-cm4-carrier#files) | Published built release `9eab874f-0a4e-4a13-ba74-98774c61bcf3`, source package v0.2.6. Full board/component CAD: 356 CAD objects, including its module sockets. The latest package source was v0.2.8; the pinned built model is intentionally identified separately. The previous plain 90 × 98 mm envelope is removed. |

Sources, hashes, conversion settings and qualified motor dimensions are in
[the CAD source lock](../public/desktop-robot/cad/source-lock.json). The board
exports use `circuit-json-to-gltf@0.0.143`, without board textures; component
meshes and placements are retained. The embedded legacy carrier socket URL
returned 403, so the same socket asset was fetched from the pinned release's
current download endpoint. All resolved conversion asset fetches returned 200.
The renderer batches static geometry by matching material without decimating,
resizing or replacing the CAD. Original source GLBs are retained for reuse.

The CG58's Ø5 input, Ø22 register and 31 mm mounting pattern match this NEMA17
family. With the motor front at z=0, the imported cartridge translates +24 mm:
its eccentric shaft engagement is z=6…17 mm, within the modeled 24 mm shaft,
and its output face is z=40 mm. The motor PCB datum is z=−45 mm, nominally
4.2 mm clear of the motor rear. Shoulder/elbow output adapters match the source
four-hole Ø32 mm PCD; reaction-bracket/clamp concepts connect the fixed
cartridge to its parent link. They require engineered retention/preload.

The real motherboard's full component/connector envelope is about
95.2 × 16.6 × 103.2 mm. It sits at y=17 mm inside the 200 × 160 mm base;
the lowest modeled part is 2.2 mm above the base plate. The yaw drive and
rear PCB are above the board. Shaft flats, axial retention, rear-motor screw
compatibility, final cap supports, cable bend radii, thermal paths and adapter
fastener clearances still require fabrication engineering.

## Larger interchangeable claw and cameras

The claw uses the mobile robot's concept: two guided nuts on an opposed
LH/RH lead screw, rigid paddle backings and replaceable compliant pads.
Its frame is reduced to 144 mm, with a maximum 118 mm jaw gap. The inline
NEMA17/PCB cap makes the whole tool about 206 mm wide, large enough to grip
the 108 mm mailer while keeping the PCB enclosed. The narrow lower fingers
retain access between adjacent motor pockets. The two 2 mm leads change
the jaw gap by 4 mm per screw revolution; both nuts follow their carriages.

The robot-side interface has a Ø20 register and four Ø3.4 through holes on
a 40 mm square, with captive M3 fastener references. The claw is a separate
tool cartridge; a screwdriver or another head can use that same interface,
with its own power/data adapter and calibrated TCP. This is a manual bolted
tool change, not an automatic tool changer or a completed screwdriver design.
The wrist camera stays attached to the robot when the cartridge is removed.

The tool camera sits forward and to the side, aimed between the jaw pads;
the rigid bracket keeps the screw bridge out of its nominal central sightline.
A second camera on a connected fixed mast overlooks the source/filling area.
These are protected camera envelopes, not verified CAD for a specific Arducam
model, calibrated optics, a vision algorithm or collision-certified sightlines.

Foam gripping needs more than oversized fingers. This concept assumes a
compliant printed TPU insert that can temporarily compress from 98.6 to
85 mm across its width. The 32 mm passive spring-loaded stripper holds the
insert down while the fingers retract vertically; the foam expands only after
the tips clear its upper face. The jaws open fully after clearing the box rim.
This avoids opening wide fingers through the box walls. Compression force,
stripper springs, friction, recovery, infill and finger clearance require a
physical TPU trial; a stiff solid TPU block is not qualified by this animation.

## Electrical and fabrication limits

Four arm axes plus the jaw require five RP2040 driver channels. The carrier
has **four PD outputs and a shared 60 W design input budget**. A compatible
fifth PD source or reviewed power expansion remains necessary; it is not a
passive USB splitter. Separate controller PWR and DATA connections, firmware,
USB backfeed, current limits, stopping and regenerated energy require electrical
verification. The actual CM4/module, cameras and loom connectors must also be
selected and mounted before this is a complete electronic assembly.

The CG58 source passed its nominal geometry validation: 44 valid solids,
no assembled intersections, 28,840 sampled ring-pin cases and approximately
0.08 mm minimum ring/output-pin gaps. That gap is **not a PETG printer-fit
specification**. Its pins, bearings, tolerances, retention, lubrication and
fasteners are not replaced by printable stand-ins here. No load, backlash,
life or heavy-motor payload rating is established by the source or this PR.
A shoulder/elbow torque budget needs the measured tool/product/link masses,
acceleration, motor torque curve and gearbox efficiency; a brake or passive
counterbalance may be necessary. The 19:1 model is a mounting/kinematic
candidate, not a proven ratio for the final loaded arm.

Cardboard sidewall grip, lid/flap closure, unsealed-box retention and three-box
stack compression/stability need physical trials. The animation models a
pre-creased hinged lid; it does not prove that all cardboard tabs tuck or
latch. Full robot swept-volume collision checks, detailed enclosure openings,
mounting hardware and printable assembly CAD remain separate fabrication work.
The concept's short covers/links can be split for P2S/H2S printing, but this
simulation PR does not release untested robot STLs as manufacture-ready files.

## Reproduce and verify

- Run `bun test`, `bun run typecheck` and `bun run build:site`.
- Desktop tests cover queue selection, correct TPU and motor counts/colours,
  exact final pocket transforms, three-level stacking on the real shipping
  table, fixed base/human, actual model TCP/IK and level-wrist agreement,
  pause/reset, cable anchor updates, source CAD and CG58 eccentric motion.
- `cad/cg58-source.py` is the pinned source; the nominal OCC report is
  `public/desktop-robot/cad/cg58-validation.json`. Generation here used the
  installed CadQuery 2.7.0 and passed the source validator; upstream declares
  2.8.0. Core geometry/ratio was not modified.
- Download the pinned board circuit.json through the registry API. With
  `circuit-json-to-gltf@0.0.143` available, run
  `node scripts/export-desktop-board-cad.mjs input.json output.glb`.
  `CIRCUIT_JSON_TO_GLTF_MODULE` may specify an installed converter module.
- Browser checks exercise both covered and inspection views, five real motor
  modules and three 44-part gearboxes, foam handling, three completed orders,
  selection/reset and phone overflow. No physical performance is inferred.
