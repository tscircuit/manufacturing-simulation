# Integrated motor: Shopify orders, one box each

How the simulation packs and ships the [NEMA17 Motor with Integrated USB Controller](https://shop.tscircuit.com/products/nema17-motor-with-integrated-usb-controller-usb-pd-power), and where each piece comes from. The packaging files live in [tscircuit/product-packaging](https://github.com/tscircuit/product-packaging); some are still in open PRs there.

## What's in each box

| Item | Per box | Source |
| --- | --- | --- |
| Motor with integrated controller | 1, 2 or 3 | Assembled on the line (below) |
| Motor-to-board cable loop | 1 per motor, plugged in | Pre-crimped JST cable from the cable bin |
| 4 long M3 bolts | 4 per motor, holding the enclosure | Long-screw bin |
| Colour lid sticker | 1 per motor, on the cover | `products/nema17/enclosure-label/lid-square.pdf` (45.30 × 45.32 mm, colour) |
| TPU insert, lower and upper | 1 pair, sized for the count | `foam-insert` (#27, one motor) and `foam-insert/multi-motor` (#29: 2-motor, 3-compact) |
| Instruction booklet | 1 | `products/nema17-motor/integrated-booklet` (#30): 8 pages, 4 × 4.75 in |
| Box label | 1, 2 × 4 in | `products/nema17-motor/labels` (NEMA17 USB-PD Stepper Motor, AveneMark sheets) |
| FedEx label | 1, 4 × 6 in | Shopify Shipping, printed on the MUNBYN RW403B |
| USB-C cables, charger | none | The buyer supplies them |

## The line

1. **Assembly:**
   1. Motor in the jig.
   2. Remove the 4 stock screws.
   3. Enclosure tray (R1) onto the back face.
   4. Board into the tray, USB-C ports to the openings.
   5. Flat-top cover (R2) on.
   6. Drive the 4 long bolts through the cover, heads flush in their pockets.
   7. Plug in the cable loop.
   8. Rack the motor.

   The enclosure is 45.30 × 45.32 mm and 12.30 mm behind the motor (shop specifications).
2. **QC:** spin test through DATA and PWR, as on the kit line.
3. **TPU inserts:** printed one pair per order on the P1S, which only prints TPU. The P2S and H2S only print enclosures. Times are the repo's P1S estimates for both halves on one plate.

   | Motors | Insert | Time | TPU |
   | --- | --- | ---: | ---: |
   | 1 | Matched halves, thin floor (#27) | 3 h 16 min | 92 g |
   | 2 | Two-motor (#29) | 3 h 44 min | 105 g |
   | 3 | Three-motor compact, 7 × 4 × 3 in (#29) | 4 h 11 min | 124 g |

   Each closed insert is 174.8 × 98.6 × 74.8 mm, in the original 7 × 4 × 3 in mailer.
4. **Pack-out, per order:**
   1. Box open, lower cradle in.
   2. Lid sticker on each motor's cover.
   3. Each motor into its cradle, shafts alternating.
   4. Upper cradle, then the booklet on top. The closed insert leaves about 1.4 mm under the lid, and the booklet is about 0.5 mm.
   5. Close the box.
   6. Box label on the front.
   7. Into the tote.
5. **Ship-ready, per order:** box onto the bench, then its FedEx label from the MUNBYN across the lid, then into the FedEx pickup tote. At the end, the tote goes to the door.

## Decisions to confirm

- **Booklet printer.** The page didn't say which printer makes the manuals. The sim puts a colour duplex laser (assumed to be a Brother HL-L3280CDW class printer) on the label bench. Each sheet is trimmed, folded, nested and stapled by hand, about 4 s per booklet.
- **Lid sticker printer.** The sim prints the colour lid sticker on the Epson and assumes pre-cut sheets of ten. The repo also has cut lines (`lid-square-cut.svg`) if you laser-cut them on the Omni X instead.
- **Labels on the box.** A 4 × 6 FedEx label covers most of the 7 × 4 in lid, so the 2 × 4 box label goes sideways on a 7 × 3 in side. A 2 × 4 label upright is taller than the 3 in side.
- **The 4 bolts.** The sim treats them as the bolts that hold each enclosure on the motor, not as loose spare hardware in the box.
- **Motors in the insert.** The sim lays every motor socket-down, so the cable loop tucks into the lower cradle. The repo's layouts roll the third motor; check the loops in the first physical pack.
- **Booklet width.** The booklet is 4.0 in (101.6 mm), the same as the box's inside width, so it lies flat on the upper cradle with nothing to spare. Check that it doesn't buckle when the lid closes.
- **No UPC or Made in China mark** on these boxes; the kit line's laser and UPC sticker aren't used here. Add them if Shopify orders need them too.
