# CG58 cycloidal gearbox

A reusable, millimetre-based CadQuery cartridge: **19:1**, two opposed 19-lobe discs, 20 fixed ring pins, six output pins and 44 separate solids. Created through [tscircuit/create-repo#106](https://github.com/tscircuit/create-repo/pull/106).

[Interactive explorer](https://compact-cycloidal-gearbox.seveibar.chatgpt.site/) · [Robot integration](https://belt-driven-robot-explorer.seveibar.chatgpt.site/)

## Generate and reuse

Python 3.12 recommended:

```sh
python -m venv .venv
. .venv/bin/activate
pip install -e .
python cycloidal.py dist
python validate.py dist
python explode.py
python -m http.server 8000 --directory dist
```

```python
from cycloidal import GearboxConfig, build, export

config = GearboxConfig(nema_frame=14, output_radius=27, output_register_radius=19)
parts = build(config)  # dictionaries containing name, shape, motion and phase
export("out", config) # STEP assembly and tessellated JSON from the same solids
```

The supported customization surface is NEMA14/17 front-face mounting and output-adapter radii. The internal 20-pin core is deliberately constrained; changing ratio, eccentricity or profile sampling requires a separately validated design. The robot imports the same `cycloidal.py` without modifying its internals.

## Mechanical interface

| Item | Nominal value |
|---|---|
| Body / fastener envelope | Ø58 / Ø59 mm |
| Motor front datum | z = −24 mm |
| Fixed nose end / output face | z = +3 / +16 mm |
| Input | Ø5 mm shaft; opposed 0.7 mm eccentric bushings |
| Motor register | Ø22 mm |
| Motor mounting square | 31 mm NEMA17 / 26 mm NEMA14 |
| Output register | Ø38 mm standard; configurable adapter |
| Output fixings | 4 × Ø4 mm holes on Ø32 mm PCD |
| Bearings | Two 6800 (10×19×5), one 6807 (35×47×7) |
| Ring pins | 20 × Ø3×16 on Ø48 mm PCD |
| Output pins | 6 × Ø3×21 on Ø28 mm PCD |
| Discs | 4.6 mm thick, 0.2 mm axial relief at each bearing face |

The Ø59 mm fastener envelope fits the robot's smallest Ø60 mm cavity with 0.5 mm radial clearance. The larger robot joints use enlarged output flanges and registers, retaining the same core. Adapter retention and fastener sizing still need engineering for a chosen load and material.

## Motion and disassembly

The input angle is ψ and output angle is −ψ/19. Each disc center orbits by 0.7 mm with its input eccentric; the two eccentrics are 180° apart. Both discs share the output rotation. The second disc's 180° geometric phase works because the profile has an odd lobe count and the output pattern has an even pin count.

The explorer has an input slider, animation, part inspection and a **65-stage explosion**. Parts move sequentially rather than stretching the geometry. The output pins, fixed pins, bearings, cams, discs, screws and plates separate individually. Bearings are annular envelopes and the drive motor is an external interface, not a modeled internal assembly.

## Verification and limits

`validate.py` checks assembled OCC intersections at 0.001 mm³ tolerance, 721 input angles for ring/output-pin clearance, and 7,600 samples of the actual CAD spline against the analytic profile. `explode.py` checks every translation with OCC boundary sweeps, excluding parts that move as a rigid group. Reports are generated alongside the model. These are geometry checks, not a manufactured gearbox qualification or proof over continuous rotation.

The nominal 0.08 mm profile gap is **not** a printer/machining fit specification. Threads, fits, bearing race internals, lubrication, shaft flats, pin retention, fastener preload and bearing axial retention require fabrication design. The input bushings rely on the external motor shaft and its bearings. No torque, backlash, service-life, passive balance or 0.5 kg robot-payload rating is claimed.

## Sources

- [Jönköping University, cycloidal and strain-wave mechanisms](https://mechanics.ju.se/MachineElements/cycloidal-strainwave.html): profile construction, ratio and dual-disc phase relationship.
- [SKF bearing dimensions](https://cdn.skfmediahub.skf.com/api/public/0901d19680237e2b/pdf_preview_medium/0901d19680237e2b_pdf_preview_medium.pdf): 61800/61807 envelopes (commonly called 6800/6807).
- [STEPPERONLINE 17HS15-1504S1 drawing](https://www.omc-stepperonline.com/download/17HS15-1504S1.pdf) and [14HS13-0804S drawing](https://files.omc-stepperonline.com/14HS13-0804S_Full_Datasheet.pdf): substitute motor mounting interfaces.
