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
- The gripper contacts the **42.3 mm metal motor body**, clear of the PCB, enclosure and cable. Its 52 mm palm and 4 mm fingers fit the tight first seat. Open finger spacing is 48 mm; closed spacing is 42.3 mm. This needs a compliant, force-limited gripper, not a rigid position command on real hardware.
- The transfer height is **135 mm above the tabletop**. The modeled motor body clears the 79 mm mailer rim by approximately 35 mm during horizontal transfer. The arm first swings through a waypoint to avoid its folded singular region.
- Two 180 mm arm links and a 145 mm permitted vertical tool range are checked numerically. The base drives straight at 0.15 m/s and reverses before leaving. It does not turn close to the table or drive while holding an unretained motor.
- The original integrated lab's standing tables stay at **1066.8 mm**. A build for the user's **720 mm desks** needs the shorter mast configuration; the room and furniture are not resized to hide that difference.
- The source motor is already horizontal. Taking an upright motor directly from the existing rack would require a reorientation fixture or a pitch wrist, and is not implied by this scenario.
- Motor mass, clamp force, joint torque, tipping, cable protection, localization error, contact collisions and dynamic human avoidance require hardware validation. The native TPU mesh is a simplified visualization of the insert, not a printable manufacturing solid.

The check action reads modeled box opening, lower-insert ownership and tested/visible motor state. A closed box, missing insert or missing motor stops before grasp. This is not camera inference or a proof of grasp success. The camera on the robot remains a concept for locating fiducials and checking presentation on physical hardware.

## Implementation

`lib/robot-assistance/motor-loading.ts` owns only the loading sequence, native object references, state and HUD data. `robot-model.ts` adds the mobile robot. `ViewerRuntime` remains the renderer, camera/input owner and UI clock. Normal simulation pages do not instantiate the robot addon. The old autonomous carton machinery is not included in this checkout.

`tests/robot-motor-loading.test.ts` checks the correct complete product and native assets, fixed box/human positions, ownership in the native seat, precondition failures, stop/resume, repeat reset and timestep invariance. Run `bun test`, `npm run typecheck`, and `npm run build:site`.

This is a kinematic loading concept. Displayed time is illustrative, not a measured production rate or manufacturing qualification.

`fixtures/motor-loader.scad` includes a simple two-saddle motor nest and a fixed mailer corner stop. Print four stops and locate them against the actual box. These are fit-study starting parts: verify fasteners, nest contact, cable clearance and ESD liners before hardware use.
