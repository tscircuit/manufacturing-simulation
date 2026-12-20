# Desktop packing robot — MGL17-G50 supported joints

![Desktop robot with its modular screw claw](images/desktop-robot-packing.png)

Open **desktop-robot** in the repository’s Cosmos list, or `?line=desktop`
in the ordinary app. This uses the existing manufacturing UI, timing panel,
human, room, benches and finished-motor assets. The fixed robot sits at the
adjacent packing/shipping table ends and reaches across their 50 mm gap.

## Packing sequence

Each run stages the selected order and up to two successors: erected open
mailers, tested motors and recipe-ordered stacks of one-, two- or three-motor
TPU inserts. The robot picks an empty mailer, places it against the filling
stop, fits its matching lower TPU insert, loads the ordered motors and fits
the upper insert. It guides the pre-creased lid closed, grips the sidewalls
and places the mailer on the neighbouring shipping bench. Subsequent mailers
stack on that bench, limited to three. Shipping-carton packing and labels are
later operations, outside this cell.

Transfers use payload bounds, rim/stack heights and 25 mm nominal clearance.
Low polar detours avoid folding through the fixed base without raising every
transfer to a high plane. The chassis stays fixed. Shoulder stops are −10…120°,
elbow folding is limited to −130°, and yaw paths avoid crossing the cable stop.
Paths are retimed against a conservative 30°/s maximum geared-joint speed
(250 motor rpm at 50:1), and 20 mm/s maximum jaw-gap speed (300 screw rpm).
These are planning limits, not measured cycle times or motor performance.
Native cable tubes follow their moved motors, fixing stale floating rack loops.

## Selected purchased gearbox and supported mount

The three reduced axes—base yaw, shoulder and elbow—use the selected
[STEPPERONLINE MGL17-G50](https://www.omc-stepperonline.com/mgl-series-planetary-gearbox-gear-ratio-50-1-backlash-45arc-min-for-5mm-shaft-standard-nema-17-stepper-motor-mgl17-g50).
The wrist yaw and jaw screw remain direct NEMA17 drives. There are no belts.

The manufacturer’s [A4194 Rev 0 dimension drawing](https://files.omc-stepperonline.com/MGL17-G50_Full_Datasheet.pdf)
defines the external interfaces. Its vendor STEP download requires login;
**the viewer uses a drawing-based exterior, not a downloaded vendor STEP or
invented planetary internals**. Undimensioned case seams are visual approximations.

| Interface | Nominal specification / model |
| --- | --- |
| Reduction | 50:1; specified efficiency 80% |
| Motor interface | Ø5 shaft, compatible shaft length 21.5–25 mm; Ø22 register; 31 mm mounting square |
| Gearbox envelope | 66 ±0.5 mm case length; maximum Ø54 mm |
| Fixed front interface | Ø25 register, 2 mm projection; four M4 threads, 8 mm deep, on Ø35 PCD |
| Output | Ø8 keyed shaft, 21.5 ±1 mm projection; 3 × 3 × 14 mm key; M3 axial retaining thread |
| Published limits | 10 Nm maximum permissible torque; 300 N radial / 100 N axial; 1000 rpm rated / 2000 rpm maximum input |
| Backlash | ≤45 arcmin = 0.75°; about 5.8 mm at 440 mm reach for one joint |

The source also lists “moment permissible” as 20 Nm; this is not used as a
bending-load rating or a validated robot payload rating.

The fixed gearbox bolts to a 6 mm aluminium cheek through its real four-hole
front pattern. A separate machined, keyed split-clamp hub couples the Ø8 shaft
to the moving fork; an M3 end screw and washer retain it axially. The other
fork cheek carries a Ø12 stub supported by a **6801 bearing (12 × 21 × 5 mm)**
in the opposite fixed cheek. A metal bridge joins the fixed cheeks. The child
2020 extrusion clamps into a bored end block; the elbow’s parent-link clamp
connects its fixed bridge to the preceding extrusion. Bolts, T-nuts, pockets,
retainers and clearances are separate parts in the joint CAD.

Two **150 mm 2020 members** span 220 mm joint centres, giving 440 mm nominal
reach. The purchased motor and gearbox stay inline. The base uses a metal
240 × 180 × 10 mm plate, four metal support posts, yaw platform and shoulder
pedestal. Printed PETG pieces are removable covers and cable shrouds; they do
not replace the structural metal parts. The base enclosure is hollow and has
separate motor and support-post clearances. Covers keep electronics enclosed.

## Actual motor and board CAD

**Inspect CAD (remove service covers)** exposes the real electronics and
structural mounting. The purchased gearbox case remains closed.

![Inspection view](images/desktop-robot-internals.png)

| Asset | Pinned source |
| --- | --- |
| NEMA17 motor | [tscircuit family CAD](https://github.com/tscircuit/core/blob/c896d046e117c8626ca0334bfcbf381ae7e24bc2/tests/assembly/fixtures/nema17-body40.glb.gz): 42.3 mm face, 40 mm body, 31 mm pitch, Ø5 × 24 mm shaft. This is a family model; the exact owned motor remains unverified. |
| [RP2040 controller](https://tscircuit.com/imrishabh18/rp2040-motor-controller#files) | Built release `80ef730e-0cf7-4fc8-bb3c-a308b3a2e830`, v1.0.58, original board/component meshes. Five boards mount behind their motors, PCB datum −45 mm, 4.2 mm nominal rear clearance, inside service caps. |
| [USB-PD CM4 carrier](https://tscircuit.com/MustafaMulla29/usb-pd-cm4-carrier#files) | Built release `9eab874f-0a4e-4a13-ba74-98774c61bcf3`, source v0.2.6, all 356 CAD objects. Board offset −85 mm avoids the yaw support posts; its lowest component is 2.2 mm above the base plate. |

[Source lock](../public/desktop-robot/cad/source-lock.json) records hashes and
conversion settings. Models load before motion; failures surface in the UI.
Assets are self-hosted. Static CAD batching preserves triangle counts and
bounds, and the original GLBs remain available. Carrier socket CAD came from
the pinned release’s current download endpoint after its legacy URL returned
403. All resolved board-conversion asset fetches returned 200.

## Modular screw claw and cameras

The opposed LH/RH TR8×2 screw changes the jaw gap by 4 mm per revolution,
up to 118 mm. A separate 5-to-6 mm coupling keeps motor and screw shaft ends
4 mm apart. Ø6 journals run in retained 626 bearings; two Ø6 guide rods,
bored carriages, guide bushes and captured hex nuts prevent the jaws rotating.
The screw and nut threads are nominal envelopes, not fabrication thread geometry.
A matched opposed screw/nut kit or a separate machining drawing is required.
The inline motor/controller makes this a wide tool; it is not a tiny gripper.

The manual tool-change interface has a Ø20 register and four M3 positions on
a 40 mm square. A screwdriver head can share it after a separate power/data,
TCP and load design. A wrist camera stays on the robot; a second camera is on
a connected fixed mast. Camera bodies remain envelopes until exact cameras,
mounting patterns, optics and calibration are confirmed.

TPU handling assumes the insert temporarily compresses from 98.6 to 85 mm.
A passive spring-loaded stripper keeps it down while fingers withdraw; jaws
open fully above the rim. Compression force, springs, infill and recovery need
physical trials. Lid closure assumes a pre-creased hinge; tab latching,
sidewall grip and stack stability are not proven by animation.

## CAD downloads and verification

The generator is [build_mgl17_joint.py](../cad/desktop-robot/build_mgl17_joint.py),
using CadQuery 2.7.0. It creates 113 separate valid solids, a part BOM and
mode-specific STEP assemblies:

- [Supported joint](../public/desktop-robot/cad/mgl17-supported-joint.step)
- [Base stage](../public/desktop-robot/cad/mgl17-base-stage.step)
- [Jaw drive interfaces](../public/desktop-robot/cad/mgl17-jaw-drive.step)
- [Parts and nominal bounds](../public/desktop-robot/cad/mgl17-joint-bom.json)
- [Nominal fit report](../public/desktop-robot/cad/mgl17-fit-checks.json)

Run `python cad/desktop-robot/validate_mgl17_joint.py` to regenerate and check
nominal rigid intersections at sampled joint poses. Thread-pilot/fastener
engagement is intentionally excluded. This is not a full-robot continuous
collision, strength, backlash, printer-fit or manufacturing certification.
The gearbox is purchased; its drawing-based exterior must not be fabricated
as a functional planetary gearbox. Joint metal parts need machining drawings,
fit/preload and hardware selection before ordering. Cover bosses, connectors,
loom restraints, wrist retention and exact extrusion slots still need final
fabrication detailing. No robot STLs are released as manufacture-ready here.

Run `bun test`, `bun run typecheck` and `bun run build:site`. Desktop tests cover
queued orders, correct inserts/motor placements, stacking, TCP/IK agreement,
fixed base, wire anchors, pause/reset, CAD batching, 50:1 motion, fixed/moving
mount separation and planned motor speeds/stops. Browser QA covers inspection,
three completed orders, order switching and phone overflow.

## Remaining electrical and load qualification

Five controller channels exceed the carrier’s **four PD outputs and shared
60 W design input budget**. A compatible fifth PD source or reviewed expansion
is required. PWR/DATA separation, firmware, stopping, current limits, backfeed,
regeneration, thermal paths and the full enclosed harness remain engineering
work. Exact CM4 and camera hardware must also be mounted.

Payload is not rated. Measured motor/tool/link masses, motor torque curves,
acceleration and duty cycle are needed to check the 10 Nm gearbox limit and
determine whether a brake/counterbalance is needed on gravity axes. The listed
backlash needs guides or feedback for accurate packing; vision control is not
implemented. No purchase was made.
