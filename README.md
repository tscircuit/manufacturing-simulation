# manufacturing-simulation

Browser simulation of a 6'2" operator assembling and packing NEMA17 motor controller units on the unit 322 floor, with per-step cycle timing and a playable game mode.

## Usage

```sh
bun install
bun run start
```

`bun run start` opens React Cosmos; pick **pages / manufacturing-simulation**.

The simulation also runs headless, which is how the tests time the job:

```ts
import { ManufacturingSimulation } from "@tscircuit/manufacturing-simulation"

const simulation = new ManufacturingSimulation()
simulation.startScenario("run_batch")
simulation.runUntilIdle({ dtSeconds: 0.05, maxSeconds: 6000 })
simulation.ctx.progress.rowSeconds // seconds per step, summed over the batch
simulation.ctx.progress.cycleSeconds // total including walking
```

## What it simulates (batch line)

- **Floor:** unit 322 at 2325, 18'3½" × 47'5¼" (46'0¼" on the window side), with the washroom on the east wall, the entry door in the NE corner and the window wall on the west.
- **Operator:** 6'2" (1.88 m). Walks with A* around walls and tables, reaches with two-bone arm IK, and works upright at 42" standing desks (only a slight lean). Shaped limbs, a smooth head with hair, and both hands on the handles when carrying a rack, tote, tub or carton.
- **Batch:** 25 units travel the line together, one rack or tote per bench, and ship in one Amazon carton.
- **Line:** four 6' standing desks (42" high) along the window wall. The printer and label benches are standing desks too.
  1. **Assembly bench:** a foam stand of 25 NEMA17 motors, the spacer basket, three stacks of RP2040 motor controller boards, a SKIL Twist 2.0 4V screwdriver ([Ace 2033885](https://www.acehardware.com/p/2033885)) held by its grip with the bit on the screw while the other hand braces the side of the motor, clear of the screws, a jig, an empty 25-slot rack, and three Akro-Mils 30210 AkroBins: long M3 screws (blue tag), used stock screws (red tag) and pre-crimped JST-PH 2.0 motor cables, 6-pin at the motor and PHR-4 at the board (yellow tag). Everything is within reach of one standing spot. Each unit: load the motor, swap the 4 stock screws (too short once the 4 mm spacer and PCB are added) for long ones through a spacer and the PCB, plug in a cable, and rack it. The rack goes to QC when all 25 are done, or earlier with R.
  2. **QC bench:** each unit goes into a cradle with two USB-C cables (laptop data and the 10-port GaN charging station for power), spins, and moves to a second rack, which is carried to pack-out.
  3. **Pack-out bench:** each unit takes the next engraved 7×4×3" white mailer off the stack. A MUNBYN thermal printer prints its 2×1" UPC-A sticker (884400898623), and the operator tips the box onto its back and sticks it on a corner of the base, clear of the edges, at the other end from the engraved "Made in China". Then the box gets pink anti-static foam, the motor, 2 coiled USB-C cables, a 45 W charger and the 2×4" tscircuit label from the AveneMark sheets, and goes into a tote that is carried to Ship-ready.
  4. **Ship-ready bench:** all 25 boxes go into the Amazon carton. The operator folds the flaps and tapes the seam, then walks to the label bench to print two 4×6" sample labels: the FBA Box ID and the DHL carrier label. The operator carries both back to Ship-ready, sets them on the table, and puts them side by side on the flat front face, the carrier label clear of the box ID, before carrying the carton to the door.
- **East wall:**
  - **3D printers:** a Bambu Lab P2S (25 spacers per plate) and an H2S (49 per plate). Finished plates are emptied into a tub, carried to the assembly bench, and poured into the spacer basket; then the next print starts.
  - **Label printer:** an Epson EcoTank ET-2400 that prints an AveneMark sheet (10 labels) every 45 s, up to 6 in its tray. Collecting them carries the sheets to the top of the pack-out stack.
  - **UV laser:** a [ComMarker Omni X](https://store.commarker.com/products/omni-x-uv-laser-engraver) with the slide extension engraves "Made in China" on the base of 4 blank mailers per run (2 across, 2 deep, upside down). A run takes 20 s of framing plus 12 s a box. The operator unloads a finished run, loads and starts the next, and carries the engraved boxes to the pack-out stacks, like the printers' plates. The shift starts with 12 engraved boxes at pack-out, a finished run on the slide and the rest blank. In a batch run the operator fits laser trips in between benches, and waits for the last run before pack-out if needed.
- **Timing:** each per-unit step is summed over the batch. The carton is sealed, labeled, and shipped once per batch. A batch of 25 takes about 39 minutes of simulated time using estimated gesture durations.

### Amazon carton for 25

The packed mailer is about 7.25 × 4.25 × 3.1 in. The modeled **15 × 13 × 17 in (inside) carton** fits a 2 × 3 × 5 stack, leaving five positions empty for this batch. At roughly 0.56 kg per packed unit, the 25 units weigh about 14 kg (31 lb) before adding the carton and void fill. Weigh and measure the packed carton before shipping.

For real shipments, print the shipment-specific Box ID from **Send to Amazon → Print box labels**, and the carrier label from DHL with the FBA shipment ID as its reference, on a laser or 4×6 thermal printer. The Epson prints both samples in the simulation. [Amazon shipping label requirements](https://sellercentral.amazon.com/help/hub/reference/external/G200178470)

### Printer estimates

Spacers per plate is how many 42 × 42 mm spacers fit on the bed at a 46–48 mm pitch: 5 × 5 on the P2S (256 × 256 mm) and 7 × 7 on the H2S (340 × 320 mm). Plate times (2 h 10 m and 4 h) are estimates for ~2.6 g PLA parts, not slicer output.

The spacer follows `backface-spacer-4mm.scad` from motorcontrol.tscircuit.com. The label artwork is `label-preview.png` from [tscircuit/product-packaging](https://github.com/tscircuit/product-packaging). Parts follow the lab inventory where it lists them; the laptop, charging station and printers are simplified models.

### Controller board

The PCB is [imrishabh18/rp2040-motor-controller](https://tscircuit.com/imrishabh18/rp2040-motor-controller) v1.0.55, built from its `circuit.json` (`lib/models/rp2040-board-layout.ts`):

- 42.3 × 42.32 mm, 1.6 mm, with the chamfered outline and four 3.3 mm mounting holes on the 31 mm NEMA17 square.
- All 103 populated top-side parts at their placed positions (RP2040, DRV8825, CH224K, INA240s, buttons, crystal, passives), plus the 9 mm buzzer and the RGB status LED.
- **Cables:** both HRO TYPE-C-31-M-12 USB-C ports are on one edge. QC plugs the laptop's cable into **DATA** and the charging station's cable into **PWR**. The motor cable's PHR-4 slides into the side-entry S4B-PH-K-S (J1, pins A+ A− B+ B−) parallel to the board. The board is turned on the motor so J1 faces the motor's own 6-pin socket.

Parts are drawn as boxes sized from their footprints, merged into one mesh per material and shared by all boards. Table positions are placeholders until the real layout is measured.

## Second line: the bare unit, bagged

`pages/manufacturing-simulation-bare-unit.page.tsx` is a second simulation on the same floor, with the same printers, tools and operator. The full kit line is unchanged. It makes the bare unit, a motor controller kit with no motor. Each bag holds the board, one 4 mm spacer, four long M3 screws in a small pink anti-static pouch, and the motor-to-board cable.

- **No assembly bench:** that table is gone and the other benches shift up the line. QC sits where assembly used to be, the bagging bench where QC was.
- **QC:** all 25 untested boards wait in a black ESD tray (amber rim). The one test motor stays in its cradle. Each board is set on the ESD mat beside it, never screwed on. The test motor's cable, DATA and PWR are plugged in, the motor is spun, and then everything is unplugged. The board goes into the passed tray (green rim). You can test one at a time and carry the passed tray to bagging whenever you like.
- **Label printer:** prints the original 2" × 4" tscircuit labels, the same sheets as the kit line. FNSKU sheets (1" × 2-5/8", 30 to a sheet) are on the bagging bench.
- **Bagging bench:**
  1. Fill a 2" × 3" pink pouch with the 4 long screws, zip it and fold it in half.
  2. Hold an Ellbest 80 × 120 mm shielding zip bag open by hand (no bag holder). It has a yellow ESD caution sticker on the back.
  3. Put in the spacer, the board on top of it, a coiled cable and the screw pouch (two piles side by side), then zip.
  4. Lay the bag flat: tscircuit label on the front, turn it over, FNSKU label on the back, then into the tote.
- **Ship-ready:** 25 bags stand upright in a 10 × 8 × 6 in carton (about 2 lb). The carton is sealed, and the same 4 × 6 FBA box ID and DHL carrier labels as the kit line are printed. Both go on sideways, since the carton is only 6" tall: the box ID on the front, the carrier label on the back, because the 10" face can't take both.

In Cosmos, pick "manufacturing-simulation-bare-unit" (listed under the main simulation). In the vite dev server, add `?line=bagged`. The bag-size math, the bags to buy, and the Amazon packaging and labelling rules are in [docs/bare-unit-packaging.md](docs/bare-unit-packaging.md).

## Third line: integrated motor, Shopify orders

`pages/manufacturing-simulation-integrated-motor.page.tsx` (or `?line=integrated`) runs the [NEMA17 Motor with Integrated USB Controller](https://shop.tscircuit.com/products/nema17-motor-with-integrated-usb-controller-usb-pd-power) on the kit line's benches, printers and label printer. There's no laser bench and no Amazon carton: each Shopify order ships in its own box.

- **Orders:** a shift of 8 orders (#1041 to #1048) with 1, 2 or 3 motors each, 12 motors in all, in black HT-PLA or gray PPS-CF enclosures.
- **Assembly:** each motor goes in the jig. The 4 stock screws come out. Then the enclosure tray goes on the back face, the controller board goes in the tray, and the flat-top cover goes on. The 4 long bolts go through the cover, and the motor-to-board cable loop is plugged in.
- **QC:** a spin test through the enclosure's DATA and PWR ports, as on the kit line.
- **Printers:**
  - **P1S, on its own bench (TPU only):** each order gets its own TPU insert pair (lower and upper cradle), sized for its motor count. The first seven orders' inserts are already at pack-out. The P1S has just finished the last one.
  - **P2S and H2S (enclosures only):** they print the enclosure trays and covers. Eight sets are stacked at assembly. The last four sit on the printer plates until someone fetches them.
  - **Booklet printer, on the label bench:** a colour duplex laser (assumed to be a Brother HL-L3280CDW class printer) prints the 8-page manuals. Four folded booklets are at pack-out. Six more are printed and wait to be trimmed, folded, nested and stapled (about 4 s each), then carried to pack-out.

  "Whole line" fetches whatever is missing before the bench that needs it.
- **Pack-out, by order:**
  1. The first motor of an order opens a mailer (no pink foam) and seats the lower cradle.
  2. Each motor gets the colour lid sticker on its cover and goes into its cradle, socket down.
  3. The last motor of the order closes the box: the upper cradle, the 4 × 4.75" booklet, then the lid.
  4. The 2 × 4" box label goes sideways on the front, and the box goes into the tote.
- **Ship-ready:** each box gets its own 4 × 6" FedEx label from Shopify, printed on the MUNBYN and laid across the lid. It then goes into the FedEx pickup tote, which is carried to the door.

In Cosmos, pick "manufacturing-simulation-integrated-motor", its own entry next to the other two lines. In the vite dev server, add `?line=integrated`.

The insert, booklet and label sizes, the insert print times, and what still needs confirming are in [docs/integrated-motor-packaging.md](docs/integrated-motor-packaging.md).

## Fourth line: the double-sided BLDC controller

`pages/manufacturing-simulation-bldc-controller.page.tsx` (or `?line=bldc`) builds the double-sided RP2040 USB-PD BLDC controller on the kit's four line benches. Its boards come assembled from JLCPCB and its case parts arrive printed, so there's no printer, label or laser bench on the floor. The job is the first order: two assembled panels, so two controllers, each with a motor that carries the panel's encoder board.

- **Assembly, the controller:** an assembled panel is snapped apart (two side rails, then the encoder board). The board goes onto the printed base with 4 M3 screws. The OLED and its door go into the lid with 2 M2 screws. The lid is turned over for the five button caps, the ribbon goes into J21, and the base closes the case with 4 M2 screws. Then the knob goes on.
- **Assembly, the motor:** a 2212 outrunner is held base-up in a block. The printed holder is screwed to its base with 4 brass M3 screws. The 6 × 3 mm magnet is glued into its printed cap standing on its edge, and the cap is glued onto the end of the shaft. The panel's encoder board is screwed to the holder's four posts, facing the magnet, and the encoder cable is plugged in.
- **Test:** the laptop's USB-C into DATA loads the firmware onto the blank RP2040. With PWR, the motor's three leads and its encoder cable plugged in, the controller spins the motor and reads the magnet's angle. Then everything is unplugged.
- **Pack-out and ship-ready:** each controller goes into a plain mailer with its motor and a USB-C cable, then into the outbound tote, which is carried to the door. This packaging is a stand-in; none has been chosen yet.

In Cosmos, pick "manufacturing-simulation-bldc-controller". In the vite dev server, add `?line=bldc`. The parts list, every step, and what is simplified or still to confirm are in [docs/bldc-controller-line.md](docs/bldc-controller-line.md).

## Controls

| Input | Action |
| --- | --- |
| Drag | Orbit the camera |
| Scroll or pinch | Zoom, down to the screws |
| Right-drag or Shift-drag | Pan |
| 1 / 2 / 3 | Overview / Follow / Close-up camera |
| G | Toggle game mode |
| M | Sound on or off |
| WASD or arrows | Walk (game mode) |
| E | At a bench, run all of its remaining work without stopping. At the printers, collect finished plates into a tub; at the assembly bench with a tub, refill the spacer basket. While anything runs, E pauses it in place. Walk away and E at any other bench does that bench's work; E back at the paused bench carries on where you stopped (game mode) |
| R | Carry what's ready to the next bench now, take an empty rack or tote back, or seal, label and ship the carton (game mode) |
| F | Pick up or put back the screwdriver (game mode) |
| C | Go back to the paused or set-aside work and carry on (game mode) |

### On a phone or tablet

The page works on touch screens, best with the phone turned sideways (portrait shows a dismissible tip).

- **Panels:** both start folded as small tabs at the top. Tap one to open it as a sheet; only one opens at a time.
- **Status:** a short line at the top. Its prompts are buttons you can tap.
- **Walking (game mode):** touch anywhere on the left half of the screen and a stick appears under your thumb; lift it and the stick goes away. While a menu is open, the stick is off and a tap says "Close the menu to walk".
- **Looking around:** drag on the right half to orbit and pinch to zoom.
- **Buttons, bottom-right:** a big E, then R, C and F when they apply, and a camera button that cycles Follow, Close-up and Room.
- **Sound and auto close-up:** these are inside the Line simulation panel.

### Jumping around the line

- **It opens in game mode, one motor at a time,** at the assembly bench. Two circles sit in front of the bench:
  - **Green circle:** each E builds one more motor into the rack, up to the 25 on the foam stand.
  - **Amber circle:** E takes the rack, however full, to QC.

  QC, pack-out and ship-ready then work with that many, and the carton ships with exactly what you built.
- **Simulate: Full batch (25) or One at a time.** Full batch runs all 25 bench by bench. In Sim, One at a time runs a single motor from start to ship. Switching starts the line over.
- **3D prints are ready** finishes both running prints now, so their plates can be collected.
- **Sim or Play.** In **Sim** the operator works on their own. In **Play** you are the operator. Each mode has a line of help under the switch.
- **Scenarios (Sim).** The panel lists every scenario on the line, each with a **Run** button and a note on what's waiting:
  - the whole line;
  - each bench: assembly, QC, pack-out and ship-ready;
  - each fetch job: prints, enclosures, TPU inserts, manuals, labels and engraving.

  Run starts it now and the operator moves at once. **Stop** leaves it exactly where it is, parts set down, and it shows **Carry on**. Running a different scenario stops the current one the same way, and it waits until you go back to it. **Whole line** first carries on everything stopped, then runs the rest.
- **Benches with nothing waiting.** A bench scenario with nothing waiting starts the line over, with the whole batch done up to that bench. For example, QC starts with every motor assembled in the rack. The row says so before you press Run.
- **Leaving work in Play.** Pause with E and walk away. The operator first sets down whatever was in hand (the screwdriver, a screw, a carried rack or tote), so nothing floats. The paused work then waits at its bench while you do anything else:
  - E at any other bench does that bench's work.
  - E on a blue printer circle does that printer's job.

  To pick it back up, press E back at the paused bench, press C, or use **Carry on** in the panel's **Waiting where you left it** list. The operator walks back and carries on from exactly where you stopped. You never need Reset to switch jobs.
- **A scenario with nothing to do** (no printed labels yet, say) is greyed out, and its note says why.
- **Labels printed** fills the Epson's tray; **Take printed labels to pack-out** (or E at the label bench) carries them over.
- **Engraving done** finishes the UV laser's run; **Engrave boxes (UV laser)** (or E at the laser bench or its circle) unloads it, starts the next run and carries the engraved boxes over. Pack-out stops with a message if the next unit's box hasn't been engraved yet.
- The timing panel shows how many units are at each stage, how many labels are at pack-out, and the spacer and printer status.

### Sound

Synthesized in the browser with WebAudio, with no audio files. It starts after your first click or key press. Everything plays through a small-office reverb. The operator's sounds are panned and get quieter as the camera moves away.

- **Screwdriver:** the SKIL Twist is modelled as a ~15,000 rpm brushed motor, with motor whine, commutator buzz, planetary gear mesh and brush hiss. It clicks on, spins up, and coasts down with falling pitch. It labours (lower pitch) breaking a stock screw loose and as a long screw seats, then the clutch ratchets.
- **Stepper:** the spin test now accelerates, cruises and decelerates. The NEMA17's tone follows its real step rate (200 steps per revolution at the rotor's measured speed), so it sweeps up and down like a stepper on a DRV8825, with a knock when the coils energize.
- **Other sounds:**
  - footsteps, with a heel strike then the sole
  - a crisp USB-C detent and a duller JST latch
  - M3 screws pinging and bouncing in the bin
  - the board's 2.7 kHz buzzer chirp and the laptop's pass chime
  - cardboard creases and thumps
  - the tape gun's stick-slip screech and blade
  - PLA spacers clacking as they're poured
- **Printers:** the Epson's pick roller, carriage passes and eject, and the Bambu finish tone. They're quieter the further the camera is from those benches. There's no continuous background noise: the room is silent between sounds.

Use the Sound checkbox or M to mute.

When the operator stands between the camera and the work, or the camera is zoomed inside him, his body fades out so the work stays visible.

## Code layout

| Path | Contents |
| --- | --- |
| `lib/layout` | Floor plan, table placements and stations. Table positions are placeholders; change them in `station-layout.ts`. |
| `lib/models` | Three.js models: tables, NEMA17, spacer, PCB, screwdriver, bins, cables and plugs, laptop, chargers, white mailer with foam, label sheet, printer, room. |
| `lib/world` | Builds the benches and remembers where each part sits. |
| `lib/navigation` | Walkable-floor test, nav grid and A* path finding. |
| `lib/operator` | 6'2" operator rig, two-bone IK and per-frame pose. |
| `lib/tasks` | Generator-based coroutines and operator motions (walk, reach, grab, move, place, plug in, unplug). |
| `lib/job` | The batch plan (`job-plan.ts`): stages per bench, per-unit steps, carries, and printer refills. |
| `lib/simulation` | `ManufacturingSimulation`, scenarios and game-mode actions. No DOM dependencies. |
| `lib/viewer` | React viewer: renderer, camera, HUD and input. |

Each job step is a `JobStep` whose `run` is a generator, so its gestures advance one simulation step at a time and are timed automatically. Add a step by writing a generator from the motions in `lib/tasks/operator-motions.ts` and adding it to a stage in `lib/job/job-plan.ts`. `BATCH_SIZE` in `lib/layout/station-layout.ts` sets the batch.

## Development

```sh
bun test
bun run typecheck
bun run format
```

## Deploy

Vercel builds the Cosmos export with `bun run build:site` and serves `cosmos-export/` (see `vercel.json`). The simulation alone, without the Cosmos sidebar, is at:

```
/renderer.html?fixtureId=%7B%22path%22%3A%22pages%2Fmanufacturing-simulation.page.tsx%22%7D&locked=true
```

## Mobile robot order fulfillment

The native Robot assistance page collects 1–3 colour-matched completed motors,
picks loose open cartons with 200 mm padded jaws, packs the matching TPU pair and
places the finished boxes directly on the handoff bench. A single-level mast-bolted carrying deck
carries each box between tables. The three-order run keeps the original scene
and HUD, one dock per work area and low clearance-based motor lifts.

See [robot-order-build.md](docs/robot-order-build.md) for the 2020 frame schedule,
direct-grip dimensions and physical validation limits. Printable fit coupons:
[fit-parts.scad](cad/robot/fit-parts.scad).
