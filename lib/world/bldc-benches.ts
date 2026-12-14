import { BLDC_UNIT_COUNT } from "lib/job/bldc-order"
import { WORK_TABLE } from "lib/layout/station-layout"
import {
  BLDC_CASE,
  type BldcCaseBase,
  type BldcCaseLid,
  createBldcButtonCap,
  createBldcCaseBase,
  createBldcCaseLid,
  createBldcScreenDoor,
  createBldcSpeedKnob,
  createM2Screw,
} from "lib/models/bldc-enclosure"
import { type BldcPanel, createBldcPanel } from "lib/models/bldc-panel"
import { createBldcTray } from "lib/models/bldc-tray"
import { createCoiledUsbCable } from "lib/models/coiled-usb-cable"
import { createFlexCable, type FlexCable } from "lib/models/flex-cable"
import type { MotorRack } from "lib/models/motor-rack"
import { createM3Screw } from "lib/models/nema17-motor"
import { createOledModule, type OledModule } from "lib/models/oled-module"
import {
  BRASS_SCREWS,
  createBrassScrew,
  createDiscMagnet,
  createEncoderHolder,
  createGlueBottle,
  createMagnetCap,
  createMotorNest,
  createOutrunnerMotor,
  DISC_MAGNET,
  type EncoderHolder,
  type OutrunnerMotor,
} from "lib/models/outrunner-motor"
import { createPackingTote, type PackingTote } from "lib/models/packing-tote"
import { createPartsBin } from "lib/models/parts-bin"
import {
  type CablePlug,
  createBananaPlug,
  createJstPlug,
} from "lib/models/plugs"
import {
  createWhiteMailerBox,
  WHITE_MAILER_BOX,
  type WhiteMailerBox,
} from "lib/models/white-mailer-box"
import { createBoxMesh, createStandardMaterial } from "lib/scene/primitives"
import {
  ASSEMBLY_BENCH_SPOTS,
  PACK_OUT_BENCH_SPOTS,
  PLUG_LYING_QUATERNION,
  QC_BENCH_SPOTS,
  SCREW_LYING_QUATERNION,
} from "lib/world/bench-spots"
import { Euler, Group, Quaternion, Vector3 } from "three"

const TOP = WORK_TABLE.topHeightM
const MM = 0.001

/** Repeatable pseudo-random number in [0, 1) for scattering spare screws. */
function scatter(seed: number): number {
  const value = Math.sin(seed * 127.1) * 43758.5453
  return value - Math.floor(value)
}
const MAT_THICKNESS_M = 0.0012

/**
 * The assembly bench for the BLDC controller. The assembled panels wait in a
 * tray on the right; the printed case parts, the screens and the screw bins
 * stand along the back; the work is done on an ESD mat in front of the
 * operator, and each finished controller goes in the tray on the left with
 * its motor. The motors, their printed holders and the encoder cables are on
 * the right, around the block the motor is held in while its encoder goes on.
 */
export const BLDC_ASSEMBLY_SPOTS = {
  panelTray: new Vector3(0.44, TOP, 0.15),
  mat: new Vector3(-0.07, TOP, 0.2),
  /** Right end of the mat: where a panel is snapped apart. */
  snap: new Vector3(0.075, TOP + MAT_THICKNESS_M, 0.18),
  /** Middle of the mat: where the base stands while the controller is built. */
  work: new Vector3(-0.04, TOP + MAT_THICKNESS_M, 0.2),
  /** Left end of the mat: where the lid gets its screen and button caps. */
  lidWork: new Vector3(-0.16, TOP + MAT_THICKNESS_M, 0.2),
  /** Where a snapped-off encoder board waits until its motor is ready for it. */
  encoderRest: new Vector3(0.155, TOP, 0.3),
  scrapBox: new Vector3(0.3, TOP, -0.2),
  baseStack: new Vector3(0.05, TOP, -0.23),
  lidRow: new Vector3(-0.1, TOP, -0.23),
  doorStack: new Vector3(-0.32, TOP, -0.25),
  knobRow: new Vector3(-0.32, TOP, -0.17),
  screenTray: new Vector3(0.17, TOP, -0.22),
  /** The bin row: button caps, M2 x 4, M3 x 8, then the two brass sizes for the motor. */
  capBin: ASSEMBLY_BENCH_SPOTS.cableBin,
  m2ScrewBin: ASSEMBLY_BENCH_SPOTS.usedScrewBin,
  m3ScrewBin: ASSEMBLY_BENCH_SPOTS.longScrewBin,
  m3BrassBin: new Vector3(0.23, TOP, 0),
  m25BrassBin: new Vector3(0.345, TOP, 0),
  /** The block that holds a motor base-up while the holder, cap and encoder board go on. */
  motorNest: new Vector3(0.215, TOP, 0.17),
  /** Front right corner of the mat: where a magnet is glued into its cap. */
  capWork: new Vector3(0.1, TOP + MAT_THICKNESS_M, 0.28),
  /** A small dish of magnets and printed caps, and the glue beside it. */
  partsDish: new Vector3(0.265, TOP, 0.28),
  glueBottle: new Vector3(0.265, TOP, 0.34),
  motorStock: new Vector3(0.47, TOP, -0.21),
  holderStock: new Vector3(0.47, TOP, -0.09),
  /** Each encoder cable lies with one plug here and the other 8 cm to its right. */
  encoderCables: new Vector3(0.42, TOP + 0.0023, 0.29),
}

/**
 * The test bench. The controller sits on a mat with its buttons toward the
 * operator: USB-C on its left, the motor sockets and the encoder plug at the
 * back, where its own motor stands on the printed holder.
 */
export const BLDC_QC_SPOTS = {
  mat: new Vector3(-0.085, TOP, 0.17),
  test: new Vector3(-0.1, TOP + MAT_THICKNESS_M, 0.21),
  /** Behind the middle motor socket, a lead's length away. */
  motor: new Vector3(-0.088, TOP + MAT_THICKNESS_M, 0.085),
  dataPlugRest: new Vector3(-0.215, TOP + 0.0031, 0.172),
  powerPlugRest: new Vector3(-0.215, TOP + 0.0031, 0.25),
}

export const BLDC_PACK_SPOTS = {
  boxStack: new Vector3(0.22, TOP, -0.22),
  cableCoils: PACK_OUT_BENCH_SPOTS.cableCoilStacks[0],
  packing: PACK_OUT_BENCH_SPOTS.packing,
}

export const BLDC_SHIP_SPOTS = {
  outboundTote: new Vector3(-0.05, TOP, -0.05),
}

/** A USB-C plug lying flat with its wire pointing along -X, to the left of the controller. */
export const BLDC_USB_PLUG_REST_QUATERNION = new Quaternion().setFromEuler(
  new Euler(Math.PI / 2, 0, Math.PI / 2),
)
/** A plug lying with its pin toward +Z: toward the controller's rear wall, once the motor stands behind it. */
export const BLDC_REAR_PLUG_REST_QUATERNION = new Quaternion().setFromEuler(
  new Euler(-Math.PI / 2, 0, 0),
)
/** Lid or closed case turned roof-down. */
export const BLDC_FLIPPED_QUATERNION = new Quaternion().setFromEuler(
  new Euler(0, 0, Math.PI),
)

/** Everything that becomes one finished controller, and the box it leaves in. */
export interface BldcUnitParts {
  /** As delivered: board, encoder board and the two waste pieces. */
  panel: BldcPanel
  base: BldcCaseBase
  lid: BldcCaseLid
  door: Group
  oled: OledModule
  knob: Group
  /** UP, DOWN, OK, BACK, ARM. */
  caps: Group[]
  /** Four M3 x 8 through the board into the base's posts. */
  boardScrews: Group[]
  /** Two M2 x 4 through the screen door's tabs. */
  doorScrews: Group[]
  /** Four M2 x 4 up through the base into the lid's corner posts. */
  caseScrews: Group[]
  /** The Readytosky 2212 this controller is tested with and leaves with. */
  motor: OutrunnerMotor
  holder: EncoderHolder
  magnetCap: Group
  magnet: Group
  /** Four brass M3 x 5 through the holder's plate into the motor's base. */
  motorScrews: Group[]
  /** Four brass M2.5 x 5 through the encoder board into the holder's posts. */
  encoderScrews: Group[]
  /** U, V, W: the motor's own leads, each ending in a 4 mm plug. */
  motorLeads: BldcMotorLead[]
  encoderCable: BldcEncoderCable
  box: WhiteMailerBox
  usbCable: Group
}

/** A motor phase lead with its 4 mm plug. */
export interface BldcMotorLead {
  plug: CablePlug
  cable: FlexCable
  /** Where the plug lies when it is not in a socket, in the motor's frame. */
  stowPosition: Vector3
}

/** The 5-wire encoder cable: one JST PH plug for the encoder board (J30), one for the controller (J20). */
export interface BldcEncoderCable {
  motorPlug: CablePlug
  boardPlug: CablePlug
  cable: FlexCable
}

/** Where the controller-end plug of the encoder cable is tucked, in the motor's frame, when it is out of J20. */
export const BLDC_ENCODER_PLUG_STOW = new Vector3(-0.012, -0.0142, 0.034)
/** The encoder cable's slack once it is on a motor, in the motor's frame. */
export const BLDC_ENCODER_CABLE_SLACK = new Vector3(-0.012, 0, 0.012)

/** BLDC controller line only: its trays, bins, the motor nest and the outbound tote. */
export interface BldcBenches {
  /** The assembled panels as they arrive, on the assembly bench. */
  panelTray: MotorRack
  /** Finished controllers with their motors, carried from assembly to the test bench. */
  finishedTray: MotorRack
  /** Controllers that passed, carried from the test bench to pack-out. */
  passedTray: MotorRack
  scrapBox: Group
  /** Rails and fillers snapped off so far. */
  scrap: Group[]
  m3ScrewBin: Group
  m2ScrewBin: Group
  m3BrassBin: Group
  m25BrassBin: Group
  capBin: Group
  motorNest: Group
  glueBottle: Group
  /** Where the boxed controllers wait, then go to the door in. */
  outboundTote: PackingTote
  unitParts: BldcUnitParts[]
}

function addMat(params: {
  table: Group
  center: Vector3
  size: [number, number]
}): void {
  params.table.add(
    createBoxMesh({
      size: [params.size[0], MAT_THICKNESS_M, params.size[1]],
      material: createStandardMaterial({ color: 0x3a6e9a, roughness: 0.9 }),
      position: [params.center.x, TOP + MAT_THICKNESS_M / 2, params.center.z],
    }),
  )
}

/**
 * The line's four screws. M3 x 8 socket heads hold the board down and M2 x 4
 * pan heads hold the door and close the case; the two brass sizes go beside
 * the encoder magnet.
 */
export type BldcScrewKind = "m3" | "m2" | "m3_brass" | "m2_5_brass"
export const BLDC_SCREWS: Record<
  BldcScrewKind,
  { name: string; shankM: number; headHeightM: number; headRadiusM: number }
> = {
  m3: {
    name: "M3 x 8",
    shankM: 0.008,
    headHeightM: 0.003,
    headRadiusM: 0.00275,
  },
  m2: {
    name: "M2 x 4",
    shankM: 0.004,
    headHeightM: 0.0013,
    headRadiusM: 0.0019,
  },
  m3_brass: { name: "brass M3 x 5", ...BRASS_SCREWS.m3x5 },
  m2_5_brass: { name: "brass M2.5 x 5", ...BRASS_SCREWS.m2_5x5 },
}
const SPARE_SCREW_COUNT = 10

function createBldcScrew(kind: BldcScrewKind): Group {
  if (kind === "m3")
    return createM3Screw({ shankLengthM: BLDC_SCREWS.m3.shankM })
  if (kind === "m2") return createM2Screw()
  return createBrassScrew(kind === "m3_brass" ? "m3x5" : "m2_5x5")
}

/** Lay out a unit's next screws at the front of their bin, heads to the left. */
export function setOutBldcScrews(params: {
  bin: Group
  kind: BldcScrewKind
  count: number
}): Group[] {
  return Array.from({ length: params.count }, (_, index) => {
    const screw = createBldcScrew(params.kind)
    screw.position.set(
      (index - (params.count - 1) / 2) * 0.018,
      0.0025 + BLDC_SCREWS[params.kind].headRadiusM,
      0.04,
    )
    screw.quaternion.copy(SCREW_LYING_QUATERNION)
    params.bin.add(screw)
    return screw
  })
}

/** How high each base sits above the one under it in the stack. */
const BASE_STACK_PITCH_M = 0.0086

const LEAD_COLORS = [0xd23b2e, 0xe2c23a, 0x2b5fd6]

/** A motor as it comes: three leads, each already ending in a 4 mm plug. */
function createMotorWithLeads(): {
  motor: OutrunnerMotor
  motorLeads: BldcMotorLead[]
} {
  const motor = createOutrunnerMotor()
  const motorLeads = motor.leadAnchors.map((anchor, index) => {
    const plug = createBananaPlug({ sleeveColor: LEAD_COLORS[index] })
    const stowPosition = new Vector3((index - 1) * 0.011, 0.004, 0.06)
    plug.group.position.copy(stowPosition)
    plug.group.quaternion.copy(BLDC_REAR_PLUG_REST_QUATERNION)
    motor.group.add(plug.group)
    const cable = createFlexCable({
      startAnchor: anchor,
      endAnchor: plug.wireAnchor,
      color: LEAD_COLORS[index],
      radiusM: 0.0013,
      // The motor travels in trays, a box and a tote: no bench top to rest on.
      minYM: 0,
      slackOffset: new Vector3(0, 0.003, 0),
      leadLengthM: 0.008,
    })
    cable.slackFrame = motor.group
    return { plug, cable, stowPosition }
  })
  return { motor, motorLeads }
}

function createEncoderCable(): BldcEncoderCable {
  const motorPlug = createJstPlug({ pinCount: 5 })
  const boardPlug = createJstPlug({ pinCount: 5 })
  const cable = createFlexCable({
    startAnchor: motorPlug.wireAnchor,
    endAnchor: boardPlug.wireAnchor,
    color: 0x1f2226,
    radiusM: 0.0016,
    minYM: 0,
    slackOffset: new Vector3(0, 0.002, 0.012),
    leadLengthM: 0.008,
  })
  return { motorPlug, boardPlug, cable }
}

function createUnitParts(): BldcUnitParts {
  return {
    panel: createBldcPanel(),
    base: createBldcCaseBase(),
    lid: createBldcCaseLid(),
    door: createBldcScreenDoor(),
    oled: createOledModule(),
    knob: createBldcSpeedKnob(),
    caps: Array.from({ length: 5 }, () => createBldcButtonCap()),
    boardScrews: [],
    doorScrews: [],
    caseScrews: [],
    ...createMotorWithLeads(),
    holder: createEncoderHolder(),
    magnetCap: createMagnetCap(),
    magnet: createDiscMagnet(),
    motorScrews: [],
    encoderScrews: [],
    encoderCable: createEncoderCable(),
    box: createWhiteMailerBox({ withFoam: false }),
    usbCable: createCoiledUsbCable(),
  }
}

/** The finished and the passed tray: each pocket takes a controller and, to its right, its motor. */
const UNIT_TRAY_POCKET = { pocketWidthM: 0.17, pocketDepthM: 0.078 }

function setUpAssemblyBench(params: {
  table: Group
  unitParts: BldcUnitParts[]
}) {
  const { table, unitParts } = params
  const spots = BLDC_ASSEMBLY_SPOTS
  addMat({ table, center: spots.mat, size: [0.4, 0.26] })
  const panelTray = createBldcTray({
    pocketCount: BLDC_UNIT_COUNT,
    pocketWidthM: 0.086,
    pocketDepthM: 0.104,
    rimColor: 0xd9a400,
  })
  panelTray.group.position.copy(spots.panelTray)
  const finishedTray = createBldcTray({
    pocketCount: BLDC_UNIT_COUNT,
    ...UNIT_TRAY_POCKET,
    rimColor: 0x2c64a8,
  })
  finishedTray.group.position.copy(ASSEMBLY_BENCH_SPOTS.finishedRack)
  table.add(panelTray.group, finishedTray.group)

  // An open cardboard box for the rails and fillers.
  const scrapBox = new Group()
  scrapBox.position.copy(spots.scrapBox)
  const cardboard = createStandardMaterial({ color: 0xc49a6c, roughness: 0.95 })
  scrapBox.add(
    createBoxMesh({
      size: [0.14, 0.004, 0.16],
      material: cardboard,
      position: [0, 0.002, 0],
    }),
  )
  for (const [x, z, w, d] of [
    [0, -0.078, 0.14, 0.004],
    [0, 0.078, 0.14, 0.004],
    [-0.068, 0, 0.004, 0.16],
    [0.068, 0, 0.004, 0.16],
  ])
    scrapBox.add(
      createBoxMesh({
        size: [w, 0.05, d],
        material: cardboard,
        position: [x, 0.025, z],
      }),
    )
  const m3ScrewBin = createPartsBin({ labelColor: 0x2f6fb0 })
  m3ScrewBin.position.copy(spots.m3ScrewBin)
  const m2ScrewBin = createPartsBin({ labelColor: 0xf2c230 })
  m2ScrewBin.position.copy(spots.m2ScrewBin)
  const capBin = createPartsBin({ labelColor: 0x8a8f96 })
  capBin.position.copy(spots.capBin)
  const m3BrassBin = createPartsBin({ labelColor: 0xc8a24a })
  m3BrassBin.position.copy(spots.m3BrassBin)
  const m25BrassBin = createPartsBin({ labelColor: 0xe07b39 })
  m25BrassBin.position.copy(spots.m25BrassBin)
  table.add(scrapBox, m3ScrewBin, m2ScrewBin, capBin, m3BrassBin, m25BrassBin)
  // Spare screws at the back of each bin; a unit's own are set out when needed.
  for (const [binIndex, [bin, kind]] of (
    [
      [m3ScrewBin, "m3"],
      [m2ScrewBin, "m2"],
      [m3BrassBin, "m3_brass"],
      [m25BrassBin, "m2_5_brass"],
    ] as const
  ).entries())
    for (let index = 0; index < SPARE_SCREW_COUNT; index++) {
      const screw = createBldcScrew(kind)
      screw.position.set(
        (scatter(index + 40 + binIndex * 30) - 0.5) * 0.07,
        0.0025 + BLDC_SCREWS[kind].headRadiusM,
        -0.045 + scatter(index + 90) * 0.04,
      )
      screw.quaternion.copy(SCREW_LYING_QUATERNION)
      screw.rotateOnWorldAxis(
        new Vector3(0, 1, 0),
        scatter(index + 110) * Math.PI * 2,
      )
      bin.add(screw)
    }

  // The motor's corner: the nest, a dish of magnets and caps, and the glue.
  const motorNest = createMotorNest()
  motorNest.position.copy(spots.motorNest)
  const glueBottle = createGlueBottle()
  glueBottle.position.copy(spots.glueBottle)
  table.add(
    motorNest,
    glueBottle,
    createBoxMesh({
      size: [0.05, 0.002, 0.05],
      material: createStandardMaterial({ color: 0x23262b, roughness: 0.7 }),
      position: [spots.partsDish.x, TOP + 0.001, spots.partsDish.z],
    }),
  )

  // A shallow tray the screens lie in, glass up.
  table.add(
    createBoxMesh({
      size: [0.11, 0.003, 0.05],
      material: createStandardMaterial({ color: 0x23262b, roughness: 0.7 }),
      position: [spots.screenTray.x, TOP + 0.0015, spots.screenTray.z],
    }),
  )
  for (const [index, parts] of unitParts.entries()) {
    // Panels lie in the tray with the main board toward the back.
    panelTray.group.add(parts.panel.group)
    parts.panel.group.position
      .copy(panelTray.slots[index].position)
      .add(new Vector3(0, 0, -0.02))
    // Bases in one stack, the first unit's on top.
    table.add(parts.base.group)
    parts.base.group.position
      .copy(spots.baseStack)
      .add(
        new Vector3(0, (unitParts.length - 1 - index) * BASE_STACK_PITCH_M, 0),
      )
    // Lids side by side; they are too tall to stack.
    table.add(parts.lid.group)
    parts.lid.group.position
      .copy(spots.lidRow)
      .add(new Vector3(-index * 0.095, -BLDC_CASE.lidBottomYM, 0))
    table.add(parts.door)
    parts.door.position
      .copy(spots.doorStack)
      .add(
        new Vector3(
          0,
          (unitParts.length - 1 - index) * BLDC_CASE.doorThicknessM,
          0,
        ),
      )
    table.add(parts.knob)
    parts.knob.position.copy(spots.knobRow).add(new Vector3(index * 0.03, 0, 0))
    table.add(parts.oled.group)
    parts.oled.group.position
      .copy(spots.screenTray)
      .add(new Vector3((index - (unitParts.length - 1) / 2) * 0.05, 0.003, 0))
    for (const [capIndex, cap] of parts.caps.entries()) {
      capBin.add(cap)
      const serial = index * parts.caps.length + capIndex
      cap.position.set(
        ((serial % 5) - 2) * 0.012,
        0.0125,
        0.03 - Math.floor(serial / 5) * 0.014,
      )
      cap.rotation.z = Math.PI / 2
    }
    // Motors stand on their bases at the back, leads toward the operator.
    table.add(parts.motor.group)
    parts.motor.group.position
      .copy(spots.motorStock)
      .add(new Vector3(index * 0.07, 0, 0))
    // Holders as printed: plate down, posts up.
    table.add(parts.holder.group)
    parts.holder.group.position
      .copy(spots.holderStock)
      .add(new Vector3(index * 0.05, 0, 0))
    parts.holder.group.quaternion.copy(BLDC_FLIPPED_QUATERNION)
    // Caps slot-up and magnets lying flat, in the dish.
    table.add(parts.magnetCap, parts.magnet)
    parts.magnetCap.position
      .copy(spots.partsDish)
      .add(new Vector3(-0.012 + index * 0.014, 0.002, -0.012))
    parts.magnetCap.quaternion.copy(BLDC_FLIPPED_QUATERNION)
    parts.magnet.position
      .copy(spots.partsDish)
      .add(
        new Vector3(
          -0.012 + index * 0.014,
          0.002 + DISC_MAGNET.thicknessM / 2,
          0.012,
        ),
      )
    // Encoder cables laid out straight, one behind the other.
    const { motorPlug, boardPlug, cable } = parts.encoderCable
    table.add(motorPlug.group, boardPlug.group)
    motorPlug.group.position
      .copy(spots.encoderCables)
      .add(new Vector3(0, 0, index * 0.035))
    motorPlug.group.quaternion.copy(PLUG_LYING_QUATERNION)
    boardPlug.group.position
      .copy(spots.encoderCables)
      .add(new Vector3(0.08, 0, index * 0.035))
    boardPlug.group.quaternion.copy(BLDC_USB_PLUG_REST_QUATERNION)
    cable.slackFrame = table
  }
  return {
    panelTray,
    finishedTray,
    scrapBox,
    m3ScrewBin,
    m2ScrewBin,
    m3BrassBin,
    m25BrassBin,
    capBin,
    motorNest,
    glueBottle,
  }
}

function setUpTestBench(params: { table: Group }) {
  const { table } = params
  addMat({ table, center: BLDC_QC_SPOTS.mat, size: [0.2, 0.26] })
  const passedTray = createBldcTray({
    pocketCount: BLDC_UNIT_COUNT,
    ...UNIT_TRAY_POCKET,
    rimColor: 0x1d9f5a,
  })
  passedTray.group.position.copy(QC_BENCH_SPOTS.readyRack)
  table.add(passedTray.group)
  return { passedTray }
}

/**
 * Set out the BLDC controller line on the kit's four benches: assembled
 * panels, printed case sets, screens and motors with their encoder parts at
 * assembly, a mat at the test bench, plain mailers at pack-out and a tote at
 * ship-ready.
 */
export function setUpBldcLine(params: {
  assemblyBench: Group
  qcBench: Group
  packOutBench: Group
  shipReadyBench: Group
}): BldcBenches {
  const unitParts = Array.from({ length: BLDC_UNIT_COUNT }, () =>
    createUnitParts(),
  )
  const assembly = setUpAssemblyBench({
    table: params.assemblyBench,
    unitParts,
  })
  const test = setUpTestBench({ table: params.qcBench })
  for (const [index, parts] of unitParts.entries()) {
    // Flat mailers and USB-C cables wait at pack-out, the first unit's on top.
    params.packOutBench.add(parts.box.group, parts.usbCable)
    parts.box.group.position
      .copy(BLDC_PACK_SPOTS.boxStack)
      .add(
        new Vector3(
          0,
          (unitParts.length - 1 - index) * (WHITE_MAILER_BOX.heightM + 0.004),
          0,
        ),
      )
    parts.usbCable.position
      .copy(BLDC_PACK_SPOTS.cableCoils)
      .add(new Vector3(0, (unitParts.length - 1 - index) * 0.0095, 0))
  }
  const outboundTote = createPackingTote({ color: 0x2f5d8a })
  outboundTote.group.position.copy(BLDC_SHIP_SPOTS.outboundTote)
  params.shipReadyBench.add(outboundTote.group)
  return {
    ...assembly,
    ...test,
    scrap: [],
    outboundTote,
    unitParts,
  }
}

/** Every cable on the BLDC line whose wire is redrawn as its ends move. */
export function getBldcCables(bldc: BldcBenches): FlexCable[] {
  return bldc.unitParts.flatMap((parts) => [
    ...parts.motorLeads.map((lead) => lead.cable),
    parts.encoderCable.cable,
  ])
}
