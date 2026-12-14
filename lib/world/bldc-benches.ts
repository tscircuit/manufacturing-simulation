import { BLDC_UNIT_COUNT } from "lib/job/bldc-order"
import { WORK_TABLE } from "lib/layout/station-layout"
import { BLDC_BOARD } from "lib/models/bldc-board-layout"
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
  createOutrunnerTestRig,
  type OutrunnerTestRig,
} from "lib/models/outrunner-test-rig"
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
 * operator, and finished controllers go in the tray on the left.
 */
export const BLDC_ASSEMBLY_SPOTS = {
  panelTray: new Vector3(0.44, TOP, 0.13),
  mat: new Vector3(-0.07, TOP, 0.2),
  /** Right end of the mat: where a panel is snapped apart. */
  snap: new Vector3(0.075, TOP + MAT_THICKNESS_M, 0.18),
  /** Middle of the mat: where the base stands while the controller is built. */
  work: new Vector3(-0.04, TOP + MAT_THICKNESS_M, 0.2),
  /** Left end of the mat: where the lid gets its screen and button caps. */
  lidWork: new Vector3(-0.16, TOP + MAT_THICKNESS_M, 0.2),
  /** Where the snapped-off encoder boards wait for the motor-mount build. */
  encoderRest: new Vector3(0.16, TOP, 0.29),
  scrapBox: new Vector3(0.3, TOP, -0.2),
  baseStack: new Vector3(0.05, TOP, -0.23),
  lidRow: new Vector3(-0.1, TOP, -0.23),
  doorStack: new Vector3(-0.32, TOP, -0.25),
  knobRow: new Vector3(-0.32, TOP, -0.17),
  screenTray: new Vector3(0.17, TOP, -0.22),
  /** The kit's bin row: M3 x 8 board screws, M2 x 4 case screws, button caps. */
  m3ScrewBin: ASSEMBLY_BENCH_SPOTS.longScrewBin,
  m2ScrewBin: ASSEMBLY_BENCH_SPOTS.usedScrewBin,
  capBin: ASSEMBLY_BENCH_SPOTS.cableBin,
}

/**
 * The test bench. The controller sits on a mat with its buttons toward the
 * operator: USB-C on its left, the motor sockets and the encoder plug at the
 * back, where the A2212 stands on its printed encoder holder.
 */
export const BLDC_QC_SPOTS = {
  mat: new Vector3(-0.14, TOP, 0.21),
  test: new Vector3(-0.14, TOP + MAT_THICKNESS_M, 0.21),
  /** Right of the leads, clear of the laptop's data cable. */
  rig: new Vector3(-0.05, TOP, 0.08),
  dataPlugRest: new Vector3(-0.27, TOP + 0.0031, 0.172),
  powerPlugRest: new Vector3(-0.27, TOP + 0.0031, 0.25),
  /** How far behind the controller's rear wall the motor plugs lie when out. */
  leadRestZ: 0.118,
  encoderPlugRest: new Vector3(-0.21, TOP + 0.0025, 0.12),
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
/** A plug lying behind the controller, its pin toward the controller's rear wall. */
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
  box: WhiteMailerBox
  usbCable: Group
}

/** A motor phase lead with its 4 mm plug. */
export interface BldcMotorLead {
  plug: CablePlug
  cable: FlexCable
  restPosition: Vector3
}

/** BLDC controller line only: its trays, the scrap box, the test rig and the outbound tote. */
export interface BldcBenches {
  /** The assembled panels as they arrive, on the assembly bench. */
  panelTray: MotorRack
  /** Finished controllers, carried from assembly to the test bench. */
  finishedTray: MotorRack
  /** Controllers that passed, carried from the test bench to pack-out. */
  passedTray: MotorRack
  scrapBox: Group
  /** Rails and fillers snapped off so far. */
  scrap: Group[]
  m3ScrewBin: Group
  m2ScrewBin: Group
  capBin: Group
  rig: OutrunnerTestRig
  /** U, V, W. */
  motorLeads: BldcMotorLead[]
  encoderCable: { plug: CablePlug; cable: FlexCable; restPosition: Vector3 }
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

/** M3 x 8 socket-head screws hold the board down; M2 x 4 pan-heads hold the door and close the case. */
export type BldcScrewKind = "m3" | "m2"
export const BLDC_M3_SHANK_M = 0.008
export const BLDC_M2_SHANK_M = 0.004
const SCREW_HEAD_RADIUS_M: Record<BldcScrewKind, number> = {
  m3: 0.00275,
  m2: 0.0019,
}
const SPARE_SCREW_COUNT = 10

function createBldcScrew(kind: BldcScrewKind): Group {
  return kind === "m3"
    ? createM3Screw({ shankLengthM: BLDC_M3_SHANK_M })
    : createM2Screw()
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
      0.0025 + SCREW_HEAD_RADIUS_M[params.kind],
      0.04,
    )
    screw.quaternion.copy(SCREW_LYING_QUATERNION)
    params.bin.add(screw)
    return screw
  })
}

/** How high each base sits above the one under it in the stack. */
const BASE_STACK_PITCH_M = 0.0086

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
    box: createWhiteMailerBox({ withFoam: false }),
    usbCable: createCoiledUsbCable(),
  }
}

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
    pocketWidthM: 0.112,
    pocketDepthM: 0.078,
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
  table.add(scrapBox, m3ScrewBin, m2ScrewBin, capBin)
  // Spare screws at the back of each bin; a unit's own are set out when needed.
  for (const [bin, kind] of [
    [m3ScrewBin, "m3"],
    [m2ScrewBin, "m2"],
  ] as const)
    for (let index = 0; index < SPARE_SCREW_COUNT; index++) {
      const screw = createBldcScrew(kind)
      screw.position.set(
        (scatter(index + (kind === "m3" ? 40 : 70)) - 0.5) * 0.07,
        0.0025 + SCREW_HEAD_RADIUS_M[kind],
        -0.045 + scatter(index + 90) * 0.04,
      )
      screw.quaternion.copy(SCREW_LYING_QUATERNION)
      screw.rotateOnWorldAxis(
        new Vector3(0, 1, 0),
        scatter(index + 110) * Math.PI * 2,
      )
      bin.add(screw)
    }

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
  }
  return { panelTray, finishedTray, scrapBox, m3ScrewBin, m2ScrewBin, capBin }
}

function setUpTestBench(params: { table: Group }) {
  const { table } = params
  const spots = BLDC_QC_SPOTS
  addMat({ table, center: spots.mat, size: [0.2, 0.15] })
  const passedTray = createBldcTray({
    pocketCount: BLDC_UNIT_COUNT,
    pocketWidthM: 0.112,
    pocketDepthM: 0.078,
    rimColor: 0x1d9f5a,
  })
  passedTray.group.position.copy(QC_BENCH_SPOTS.readyRack)
  const rig = createOutrunnerTestRig()
  rig.group.position.copy(spots.rig)
  table.add(passedTray.group, rig.group)

  const leadColors = [0xd23b2e, 0xe2c23a, 0x2b5fd6]
  const motorLeads: BldcMotorLead[] = BLDC_BOARD.motorSocketXMm.map(
    (socketXMm, index) => {
      const plug = createBananaPlug({ sleeveColor: leadColors[index] })
      const restPosition = new Vector3(
        spots.test.x + socketXMm * MM,
        TOP + 0.0036,
        spots.leadRestZ,
      )
      plug.group.position.copy(restPosition)
      plug.group.quaternion.copy(BLDC_REAR_PLUG_REST_QUATERNION)
      table.add(plug.group)
      const cable = createFlexCable({
        startAnchor: rig.leadAnchors[index],
        endAnchor: plug.wireAnchor,
        color: leadColors[index],
        radiusM: 0.0013,
        minYM: TOP + 0.002,
        slackOffset: new Vector3(0, 0.012, 0),
        leadLengthM: 0.012,
      })
      cable.slackFrame = table
      return { plug, cable, restPosition }
    },
  )
  // The rig's own encoder board keeps one end of the 5-wire cable plugged in.
  const rigPlug = createJstPlug({ pinCount: 5 })
  rig.encoderBoard.group.add(rigPlug.group)
  rigPlug.group.position.copy(rig.encoderBoard.header.position)
  rigPlug.group.quaternion.copy(rig.encoderBoard.header.quaternion)
  const encoderPlug = createJstPlug({ pinCount: 5 })
  encoderPlug.group.position.copy(spots.encoderPlugRest)
  encoderPlug.group.quaternion.copy(BLDC_REAR_PLUG_REST_QUATERNION)
  table.add(encoderPlug.group)
  const encoderWire = createFlexCable({
    startAnchor: rigPlug.wireAnchor,
    endAnchor: encoderPlug.wireAnchor,
    color: 0x1f2226,
    radiusM: 0.0016,
    minYM: TOP + 0.002,
    slackOffset: new Vector3(-0.02, 0.01, 0.02),
    leadLengthM: 0.012,
  })
  encoderWire.slackFrame = table
  return {
    passedTray,
    rig,
    motorLeads,
    encoderCable: {
      plug: encoderPlug,
      cable: encoderWire,
      restPosition: spots.encoderPlugRest,
    },
  }
}

/**
 * Set out the BLDC controller line on the kit's four benches: assembled
 * panels, printed case sets and screens at assembly, the A2212 on its encoder
 * holder at the test bench, plain mailers at pack-out and a tote at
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
  return [...bldc.motorLeads.map((lead) => lead.cable), bldc.encoderCable.cable]
}
