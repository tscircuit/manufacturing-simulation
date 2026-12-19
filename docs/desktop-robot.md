# Desktop NEMA17 packing cell (concept D01)

![Desktop packing concept in the shared manufacturing viewer](images/desktop-robot-packing.png)

Open **desktop-robot** in the existing React Cosmos fixture list, or run the
ordinary Vite entry with `?line=desktop`. The original human, room, benches,
finished motors, controller PCB geometry, mailer and TPU models are reused.
The mobile robot fixture and existing manufacturing lines remain available.

The MG400 [desktop four-axis layout](https://www.dobot-robots.com/products/desktop-four-axis/mg400.html)
is the architectural reference: stationary base yaw, two pitching links,
parallel levelling members, a downward tool and wrist yaw. The reference page
could not be retrieved during implementation, so this is not a reproduction
of its dimensions, performance, controller or safety system.

## What it does

A person stages a rack of tested finished motors and an erected mailer with
its lower TPU cradle already seated. The simulated order selects 1, 2 or 3
motors of the correct colour. The robot approaches each known rack position,
pinches the metal motor body, lifts enough to clear the box rim and payload,
transfers it to its pocket, releases and retracts vertically. It parks clear
when the order is filled. A person then fits upper TPU, closes and labels the
box. There is no driving, loose-pile perception, automatic box erection,
foam picking, cardboard folding or label application in this first scenario.
Selecting another order restages the cell; this is not an unattended magazine
or a self-replenishing production line.

The fixed base is 200 × 160 mm; the upper and fore links are 210 and 190 mm.
Targets are checked against an elbow-up inverse-kinematics solution with a
5 mm margin inside full extension. Equal-length passive ties and vertical
couplers illustrate the level-tool linkage. The wrist counter-rotates as the
base turns, and the jaws open and close. These are concept envelopes rather
than released gearbox, bearing, four-bar pivot or printable CAD assemblies.
The simulation retains the repository's 42-inch bench setting; the robot
mounts to its top, so the same relative mechanism can sit on a 720 mm desk.
No floor geometry or human asset is replaced.

## Electronics and mechanisms

| Item | Proposed integration | Status |
| --- | --- | --- |
| 5 NEMA17 motors | Base yaw, shoulder, elbow, wrist yaw, threaded-rod jaw | Native 42.3 mm / 31 mm mounting-pattern motor geometry reused; torque and exact motor model unselected |
| 5 [RP2040 motor-controller PCBs](https://tscircuit.com/imrishabh18/rp2040-motor-controller#files) | Each at its motor's back face, inside a removable joint/tool cover | Existing repository PCB geometry from circuit.json v1.0.55 reused; not a newly verified production revision |
| [USB-PD CM4 carrier](https://tscircuit.com/MustafaMulla29/usb-pd-cm4-carrier#files) | Protected compute / USB hub bay in base | 90 × 98 mm board envelope only; connector, cooling and mounting CAD still pending |
| [abse RP2354B/S3 module](https://tscircuit.com/abse/rp2354b-s3-module#files) | Possible supervisory expansion | Not required or fitted in D01; do not duplicate compute without a defined job |
| Cycloidal reductions | Coaxial motor/gearbox shoulder and elbow, no belts | Enclosed reference housings only; ratio and bearing load path must be designed from measured payload and inertia |
| Wrist camera | Shrouded camera near gripper | Position envelope only; scripted known poses, no computer-vision claim |
| Jaw | NEMA17-driven threaded rod, replaceable padded fingers and tool flange | Concept envelope; force, anti-backdrive and TPU finger clearance require real trials |

The internal native motors and PCBs are retained in the model hierarchy but
hidden with closed opaque covers. No wiring or PCB is left exposed. Wiring
is intended through the arm bodies with short pivot flex loops under guards;
bend radii, connectors and strain-relief channels are not released here.
Motor axes are coaxial with their joint reduction envelopes. The carrier
model is explicitly an envelope, not fabricated detailed PCB CAD.

**Five channels do not fit the carrier's four PD outputs.** The earlier
carrier-source audit records a shared 60 W design input budget and separate
motor-controller PWR and DATA connections. The RP2040 board is a bipolar
stepper driver, not a BLDC driver. A fifth compatible PD supply/data channel
or reviewed power expansion is needed; it is not implemented by a passive
USB splitter. Check the latest PCB source, firmware, PD contracts, motor
current limits, concurrent power demand and regenerated-energy handling
before selecting a supply. Independent motor-power stopping, hard stops,
homing/limits and a gravity-axis brake or counterbalance are future hardware
requirements, not implied by this animation.

Do not select a final gearbox ratio from the 15:1 hand-test mechanism alone.
Measure the complete product and tool masses; calculate shoulder/elbow
static torque across the workspace, acceleration and gearbox losses. Validate
bearings, stiffness, joint heating, backlash, stop behaviour and printed-part
creep before claiming motor-carrying performance. PETG covers can be split
for P2S/H2S printing; load-bearing shafts, bearings, fasteners and mount plate
still need a separate assembly design. No printable robot STL release is
included in this simulation PR.

## Validation and limits

Automated scenarios exercise one-, two- and three-motor orders, colour/count,
final pocket transforms, stationary base/human, pause/resume/reset, inverse /
forward pose agreement, level wrist orientation, and rejection of unreachable
targets. Transfer height uses the actual product bounds plus rim height and
25 mm clearance. A headless browser checks the native UI, order selection,
completion, phone overflow and JavaScript errors. Simulation cycle times are
illustrative values, not measured throughput. No payload rating, safety
certification or physically tested grasp is claimed. Full swept-volume
collision checking and printed joint/TPU finger-relief validation remain
necessary before fabrication; endpoint IK alone is not collision validation.
