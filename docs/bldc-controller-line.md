# BLDC controller: from a JLCPCB panel to a boxed, tested unit

Each unit is a controller in its printed case and a motor with the panel's encoder board on it.

How the simulation builds the double-sided RP2040 USB-PD BLDC controller (72 × 60 mm, four layers, parts on both faces), and where each number comes from. The board, its case and the encoder mount live in the `rp2040-bldc-double-sided` and `rp2040-bldc-motor-controller` tscircuit packages.

## What arrives

| Item | Count | Source |
| --- | --- | --- |
| Assembled panel (82 × 100 mm) | 2 of the 5 made | JLCPCB, Standard PCBA on both faces. One panel is the controller, the snap-off AS5047P encoder board, and a waste piece on each side. |
| Printed case set | 1 per controller | Five printed parts: base, lid, screen door, SPEED knob, button cap (× 5). |
| OLED module | 1 per controller | BuyDisplay ER-OLED015-2W: 1.54 in, 24-way 0.5 mm ribbon. |
| M3 × 8 screws | 4 per controller | Board to the base's posts. |
| M2 × 4 screws | 6 per controller | 2 for the screen door, 4 to close the case. |
| Motor | 1 per controller | Readytosky 2212 920KV outrunner, its three leads ending in 4 mm plugs. |
| Printed encoder holder | 1 per motor | A plate under the motor's base, two side walls that act as a stand, four posts for the encoder board. |
| Printed magnet cap | 1 per motor | 8.6 mm across, with an upright 3.3 × 6.3 mm slot. |
| Magnet | 1 per motor | The lab's 6 × 3 mm disc, magnetised through its thickness. |
| Brass M3 × 5 screws | 4 per motor | Holder to the motor's base. Brass, because steel beside the magnet would bend its field. |
| Brass M2.5 × 5 screws | 4 per motor | Encoder board to the holder's posts. |
| Encoder cable | 1 per motor | Five wires, a JST PH plug on each end: J30 on the encoder board, J20 on the controller. |
| Instant glue, holding block | 1 each, kept at the bench | The block holds a motor base-up while its encoder goes on. |

The simulated job is the order itself: two controllers. `BLDC_ORDER` in `lib/job/bldc-order.ts` sets the counts.

## The panel

`lib/models/bldc-board-layout.ts` holds every placed part of both boards (256 on the controller, 10 on the encoder board), taken from the package's placement file, so the model shows the real layout on both faces. The panel is drawn the way JLCPCB confirmed it:

- A 5 mm rail on the left and right, split from the boards by a V-score.
- The encoder board hangs from the controller's front edge on two perforated bridges.
- A blank filler piece sits on each side of the encoder board. In the model each filler leaves with its rail as one piece. On the real panel the filler is held to the encoder board by small tabs and is broken off as a separate piece.

## The line

1. **Assembly** (15 steps per controller):
   1. A panel from the tray onto the ESD mat.
   2. Snap off the two side rails into the scrap box.
   3. Snap off the encoder board and set it aside until its motor is ready.
   4. A printed base onto the mat, the board onto its four posts.
   5. Drive 4 M3 × 8 screws.
   6. A lid onto the mat: OLED glass into the roof with its ribbon down through the slot, then the screen door.
   7. Drive 2 M2 × 4 door screws.
   8. Turn the lid roof-down and drop the five button caps into their guides (UP, DOWN, OK, BACK, ARM).
   9. Hold the base, board down, over the lid; slide the ribbon into J21 and close its latch; lower the base.
   10. Drive 4 M2 × 4 case screws up through the base.
   11. Turn the case over and push the knob on.
   12. A motor into the holding block, base up. The printed holder goes onto its base, posts up, with 4 brass M3 × 5 screws.
   13. A drop of glue in the cap's slot and the magnet goes in, standing on its edge. A drop of glue on the shaft's end and the cap goes on through the hole in the holder's plate, held centred while the glue grabs.
   14. The encoder board onto the four posts, chip toward the magnet, with 4 brass M2.5 × 5 screws.
   15. The encoder cable into J30. The motor comes out of the block, stands on the holder's walls, and goes into the tray with its controller.
2. **Test** (5 steps per controller):
   1. The controller onto the test mat, buttons toward the operator, and its motor behind it.
   2. The laptop's USB-C into DATA. The RP2040 arrives blank and shows up as a USB drive, so this is also the firmware load.
   3. USB-PD charger into PWR, the motor's three leads into the 4 mm sockets, its encoder cable into J20.
   4. POWER on, ARM, SPEED up: the motor spins, the magnet turns with its shaft, and the laptop reads the angle. ARM off, POWER off.
   5. Unplug everything; both into the passed tray.
3. **Pack-out:** the controller, its motor and a USB-C cable into a mailer, the mailer into the tote.
4. **Ship-ready:** each mailer into the outbound tote, and the tote to the door.

The case is closed upside down because the caps are captive: they hang in the lid's guides and would fall out of a lid held the right way up.

## The magnet and the encoder board

The numbers are those of `encoder-mount/mount.py` in the `rp2040-bldc-motor-controller` package.

- **Why the magnet stands on its edge.** The AS5047P reads a field that points sideways and turns with the shaft. This disc's poles are its two flat faces, so lying flat it would look the same at every angle. Standing on its edge, the poles face sideways.
- **Where it ends up.** The magnet's rounded edge is 1.9 mm above the chip, and the chip is on the shaft's axis: its centre is 6.5 mm from the centre of the board, and the posts hold the board offset by the same amount.
- **Why the cap goes on after the holder.** The 10.6 mm hole in the holder's plate is what the 8.6 mm cap is centred in, with 1 mm of daylight all round.
- **Why the motor is built base-up.** The holder's screws, the cap and the encoder board's screws all go on from the base side. Base-up, each one goes on from above.

## Simplified, and still to confirm

- **Packaging is a placeholder.** No packaging has been chosen for this board. The mailer is the kit's 7 × 4 × 3 in box without its foam, there is no label, and nothing is shipped to a customer: the tote stops at the door.
- **Firmware load.** The case has no opening for BOOT or RESET. Loading firmware on a closed unit relies on a blank RP2040 starting in USB boot mode on its first power-up. Re-flashing a unit later means opening the case.
- **One screwdriver.** The same driver is shown for all four screw sizes; on the bench the bit is changed.
- **One motor per controller.** The package's parts list names one motor for one controller, so each of the two controllers gets its own motor and is tested with it. If the lab builds only one motor, `createUnitParts` in `lib/world/bldc-benches.ts` is where that changes.
- **The mount is not proven on a motor.** The holder and cap have not been printed and tried. Whether the shaft's end is flush with the base, and what retains it, is still to be checked on a real motor, and so is the magnet's direction of magnetisation.
- **Encoder board screws.** M2.5 × 5 follows from the 4 mm pilot holes in the posts and the 1.6 mm board. The package's parts list still names the earlier mount's nylon M2.5 × 8 screws with nuts and 1 mm spacers.
- **Glue.** The cap is held for a moment and the build carries on. The glue's real setting time is not simulated.
- **Taken as already done:** the three 3.5 mm to 4 mm adapters on the motor's leads, and the encoder cable crimped with both plugs.
- **The holding block is assumed.** Any block with a pocket for the can would do.
- **Not shown:** the four foam strips of the case, the M3 inserts being pressed into the base (they are taken as already fitted), and printing the case and motor parts. There is no printer bench on this line's floor.
- **Times are the simulation's.** Step times come from the simulated operator's motions and have not been checked against a person building a real unit. The first boards have not been built yet.
