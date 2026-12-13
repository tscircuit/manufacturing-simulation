> The current native Robot assistance page uses the order workflow documented in
> [robot-order-build.md](robot-order-build.md). The single-motor packing/carry
> demonstrations below remain in the library as regression fixtures.

# Mobile robot: load the integrated motor

This revision is based on **main `0c9a73c`**, the merged [integrated-motor line, PR #19](https://github.com/tscircuit/manufacturing-simulation/pull/19). It uses that line's actual assembled NEMA17 motor with controller board, enclosure tray, cover, four long bolts and connected cable loop. It does not pack a loose PCB, spacer, cable or screw pouch.

Select **robot-assistance** in Cosmos. The original integrated-motor page remains available alongside it. Both render `ManufacturingSimulationViewer`; the robot entry adds to the existing integrated scene. The original Sim/Play UI, scenario rows, Run/Stop/Carry on, clock, camera controls, human, tables, printers, boxes, TPU inserts and Shopify queue come from the merged repository.

## The simpler first task

Order **#1041, one motor** is the demonstration. Before the run, a person stages:

- A mailer open in four fixed corner stops, with its matching lower TPU cradle already fitted.
- A fully assembled, QC-passed motor lying horizontally in a small locating nest. Its orientation matches the cradle, so the robot needs no pitch wrist.

During the run the mobile robot approaches the packing position, checks the modeled preconditions, grips the metal motor body, lifts above the box rim, lowers the whole assembly into the native cradle seat, releases, stows and reverses into the aisle. **No human actions occur during motor loading.** The box stays in the same position throughout.

The demonstration ends with the motor loaded and the box still open. The upper insert, booklet, closure and labels follow separately; the demo does not mark the order packed or shipped. This is an autonomous loading task, not an unattended shipping line. The native integrated simulation still demonstrates the complete human process.

There is no conveyor, singulator, carton-opening machine, powered clamp, tab-folding apparatus, label applicator or moving-box animation. Mailers and consumables are simply staged at fixed positions. Other orders and box stacks remain visible in their native places. Multi-motor orders remain in the original scenario; this first robot version loads one motor.

## Design choices and physical limits

- Reuses the clean mobile base and two-link horizontal arm, with a taller Z support and narrow parallel fingers suited to the motor. The printed parts are covers, guides, the pickup nest and box stops; metal load paths, bearings, actuators and compliant gripper pads need ordinary hardware.
- The gripper contacts the **42.3 mm metal motor body**, clear of the PCB, enclosure and cable. Its gripper frame stays above the box rim while the 4 mm fingers enter the tight first seat. The in-box release spacing is 44.3 mm; closed pad spacing is 42.3 mm. This needs a compliant, force-limited gripper, not a rigid position command on real hardware.
- The transfer height is **135 mm above the tabletop**. The modeled motor body clears the 79 mm mailer rim by approximately 35 mm during horizontal transfer. The arm first swings through a waypoint to avoid its folded singular region.
- Two 230 mm arm links and a 145 mm permitted vertical tool range are checked numerically. The base drives straight at 0.15 m/s and reverses before leaving. It does not turn close to the table or drive while holding an unretained motor.
- The original integrated lab's standing tables stay at **1066.8 mm**. A build for the user's **720 mm desks** needs the shorter mast configuration; the room and furniture are not resized to hide that difference.
- The source motor is already horizontal. Taking an upright motor directly from the existing rack would require a reorientation fixture or a pitch wrist, and is not implied by this scenario.
- Motor mass, clamp force, joint torque, tipping, cable protection, localization error, contact collisions and dynamic human avoidance require hardware validation. The native TPU mesh is a simplified visualization of the insert, not a printable manufacturing solid.

The check action reads modeled box opening, lower-insert ownership and tested/visible motor state. A closed box, missing insert or missing motor stops before grasp. This is not camera inference or a proof of grasp success. The camera on the robot remains a concept for locating fiducials and checking presentation on physical hardware.

## Implementation

`lib/robot-assistance/motor-loading.ts` owns only the loading sequence, native object references, state and HUD data. `robot-model.ts` adds the mobile robot. `ViewerRuntime` remains the renderer, camera/input owner and UI clock. Normal simulation pages do not instantiate the robot addon. The old autonomous carton machinery is not included in this checkout.

`tests/robot-motor-loading.test.ts` checks the correct complete product and native assets, fixed box/human positions, ownership in the native seat, precondition failures, stop/resume, repeat reset and timestep invariance. Run `bun test`, `npm run typecheck`, and `npm run build:site`.

This is a kinematic loading concept. Displayed time is illustrative, not a measured production rate or manufacturing qualification.

`fixtures/motor-loader.scad` includes a simple two-saddle motor nest and a fixed mailer corner stop. Print four stops and locate them against the actual box. These are fit-study starting parts: verify fasteners, nest contact, cable clearance and ESD liners before hardware use.

## Wheel and arm revision in the manufacturing viewer

The current local revision keeps the existing Cosmos entry, viewer, UI and integrated lab. It replaces the two drive wheels/casters with **four 125 mm wheels**, on a 370 mm track and 320 mm wheelbase. All four wheels stay in normal fixed axle positions. There are no leveling feet, outriggers or deployable ground supports. A low steel chassis and battery enclosure represent the proposed load path. Both wheels on each side share the corresponding side's modeled drive rotation. Real parking brakes, tire compliance, skid-steering behavior, floor contact and stability still require hardware selection and tests.

The complete arm now rides on **two vertical rails and four guide blocks**, driven by a visible rotating screw and ball nut. The shoulder shelf, both arm links, wrist, hand and close-up camera all translate together. The previous wrist drop rods are removed. There is no piston, pneumatic cylinder, gas spring or counterbalance in this revision. A stepper with a holding brake is a proposed hardware envelope, not a simulation of brake behavior.

The hand is a rigid, manually removable screw-driven cartridge with captive mounting bolts and locating pins. It has guided jaws, proposed opposing screw sections, brass nuts, metal fingers and compliant pads. The paired RH/LH screw is proposed geometry and still needs sourcing and testing; it is not claimed as an existing tscircuit gripper. The small in-box release opening preserves the tight native seat clearance. The near camera is rigidly mounted to the wrist side of the tool interface; one overview camera stays at the back of the mast.

The model checks verify four grounded wheel positions and equal vertical motion of the whole arm, hand and wrist camera. They do not establish physical stiffness, traction or a payload rating. These changes are in the manufacturing checkout; the separate design viewer is not used by this page.

## Hand clearance correction

The larger screw gripper no longer uses the old narrow-hand parking point. The shoulder pivot is now 190 mm forward of the base centre (50 mm farther forward), on an extended metal shelf. The shelf and horizontal arm assembly are raised 10 mm relative to the rigid tool mount so the hand clears the shelf. The tool connector is on the outboard side of the wrist.

The hand parks at robot-local X = −100 mm, Z = 195 mm. It first moves straight forward to Z = 340 mm before sweeping laterally. On return it aligns beside the mast at that forward position, then moves straight back into its parking position. These are explicit path segments, not a visual offset of the rendered hand; the motion model and arm IK use the same revised shoulder position.

An oriented-box regression check samples the complete cycle, including its initial parked pose, approach, unpark, loading, return, final parked pose and reset. It checks the gripper, wrist camera and connector against the mast, carriage, shelf and both links with a nominal 5 mm envelope margin. The wrist yaw bearing's intentional joint with the distal link is excluded. This detects self-intersection in the modeled robot geometry; it is not contact physics or a whole-lab collision qualification.

## Onboard platform and carrying

The robot keeps a **body-mounted 170 × 120 mm carrying platform** beside the arm, with a metal bracket tied into the mast. It stays with the base rather than moving vertically with the arm. The rim remains behind the bench edge at the close dock. A pair of locating saddles supports one horizontal motor; four passive spring-keeper references provide the proposed capture. Other objects need a matching removable nest and a separate payload/stability check.

The robot page opens with **Carry motor on platform**. The arm picks the complete motor from its prepared bench nest, lowers it into the onboard fixture, releases, confirms the modeled retention state, stows and reverses 550 mm into the aisle with the motor on the platform. The payload is parented to the platform seat, so both its location and orientation follow the base. The arm is empty during travel. The drive guard rejects a gripped motor or an unconfirmed/missing platform load. This is a short transport demonstration, not a full autonomous navigation route.

The original **Load the finished motor** scenario remains in the same native scenario list. Switching between the two tasks stages a fresh demonstration; it does not pretend to continue a shared production order across resets. Stop/Carry on preserves the current scenario. The carrying platform remains visible in both tasks and is included in the hand-clearance checks.

The keeper check uses modeled part ownership and keeper presence. Clip deformation, grip force, real presence sensing, retention strength, vibration, braking and stability are not simulated or validated. Printed TPU keepers and their metal shelf attachment need physical trials before transporting a real motor. The platform is designed to restore the arm's place-and-carry function without adding ground supports or changing the four-wheel base.
