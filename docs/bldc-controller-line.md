# BLDC controller: from a JLCPCB panel to a boxed, tested unit

How the simulation builds the double-sided RP2040 USB-PD BLDC controller (72 × 60 mm, four layers, parts on both faces), and where each number comes from. The board, its case and the encoder mount live in the `rp2040-bldc-double-sided` and `rp2040-bldc-motor-controller` tscircuit packages.

## What arrives

| Item | Count | Source |
| --- | --- | --- |
| Assembled panel (82 × 100 mm) | 2 of the 5 made | JLCPCB, Standard PCBA on both faces. One panel is the controller, the snap-off AS5047P encoder board, and a waste piece on each side. |
| Printed case set | 1 per controller | Five printed parts: base, lid, screen door, SPEED knob, button cap (× 5). |
| OLED module | 1 per controller | BuyDisplay ER-OLED015-2W: 1.54 in, 24-way 0.5 mm ribbon. |
| M3 × 8 screws | 4 per controller | Board to the base's posts. |
| M2 × 4 screws | 6 per controller | 2 for the screen door, 4 to close the case. |
| Test motor | 1, kept at the bench | A2212 outrunner on the printed encoder holder, with its own encoder board and a 6 × 3 mm magnet on the shaft. |

The simulated job is the order itself: two controllers. `BLDC_ORDER` in `lib/job/bldc-order.ts` sets the counts.

## The panel

`lib/models/bldc-board-layout.ts` holds every placed part of both boards (256 on the controller, 10 on the encoder board), taken from the package's placement file, so the model shows the real layout on both faces. The panel is drawn the way JLCPCB confirmed it:

- A 5 mm rail on the left and right, split from the boards by a V-score.
- The encoder board hangs from the controller's front edge on two perforated bridges.
- A blank filler piece sits on each side of the encoder board. In the model each filler leaves with its rail as one piece. On the real panel the filler is held to the encoder board by small tabs and is broken off as a separate piece.

## The line

1. **Assembly** (11 steps per controller):
   1. A panel from the tray onto the ESD mat.
   2. Snap off the two side rails into the scrap box.
   3. Snap off the encoder board and set it aside for the motor-mount build.
   4. A printed base onto the mat, the board onto its four posts.
   5. Drive 4 M3 × 8 screws.
   6. A lid onto the mat: OLED glass into the roof with its ribbon down through the slot, then the screen door.
   7. Drive 2 M2 × 4 door screws.
   8. Turn the lid roof-down and drop the five button caps into their guides (UP, DOWN, OK, BACK, ARM).
   9. Hold the base, board down, over the lid; slide the ribbon into J21 and close its latch; lower the base.
   10. Drive 4 M2 × 4 case screws up through the base.
   11. Turn the case over, push the knob on, and set it in the tray.
2. **Test** (5 steps per controller):
   1. The controller onto the test mat, buttons toward the operator.
   2. The laptop's USB-C into DATA. The RP2040 arrives blank and shows up as a USB drive, so this is also the firmware load.
   3. USB-PD charger into PWR, the three motor leads into the 4 mm sockets, the encoder cable into J20.
   4. POWER on, ARM, SPEED up: the A2212 spins and the laptop reads the encoder. ARM off, POWER off.
   5. Unplug everything; into the passed tray.
3. **Pack-out:** the controller and a USB-C cable into a mailer, the mailer into the tote.
4. **Ship-ready:** each mailer into the outbound tote, and the tote to the door.

The case is closed upside down because the caps are captive: they hang in the lid's guides and would fall out of a lid held the right way up.

## Simplified, and still to confirm

- **Packaging is a placeholder.** No packaging has been chosen for this board. The mailer is the kit's 7 × 4 × 3 in box without its foam, there is no label, and nothing is shipped to a customer: the tote stops at the door.
- **Firmware load.** The case has no opening for BOOT or RESET. Loading firmware on a closed unit relies on a blank RP2040 starting in USB boot mode on its first power-up. Re-flashing a unit later means opening the case.
- **One screwdriver.** The same driver is shown for the M3 socket-head and the M2 pan-head screws; on the bench the bit is changed.
- **Not shown:** the four foam strips of the case, the M3 inserts being pressed into the base (they are taken as already fitted), and printing the case parts. There is no printer bench on this line's floor.
- **Times are the simulation's.** Step times come from the simulated operator's motions and have not been checked against a person building a real unit. The first boards have not been built yet.
