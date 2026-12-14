import { BLDC_BOARD } from "lib/models/bldc-board-layout"
import { BLDC_PCB } from "lib/models/bldc-controller-pcb"
import {
  BLDC_CASE,
  BLDC_CASE_BOLTS_MM,
  BLDC_DOOR_SCREWS_MM,
} from "lib/models/bldc-enclosure"
import { WHITE_MAILER_BOX } from "lib/models/white-mailer-box"
import type { SimContext } from "lib/simulation/sim-context"
import {
  BLDC_ASSEMBLY_SPOTS,
  BLDC_FLIPPED_QUATERNION,
  BLDC_PACK_SPOTS,
  BLDC_QC_SPOTS,
  type BldcBenches,
  type BldcUnitParts,
} from "lib/world/bldc-benches"
import type { ManufacturingWorld } from "lib/world/create-world"
import { Euler, type Object3D, Quaternion, Vector3 } from "three"

const MM = 0.001
const IDENTITY = new Quaternion()
/** Head height of an M2 pan-head screw; the lid rests on the door screws when turned over. */
const M2_HEAD_M = 0.0013

/** Where a part ends up: a parent and its position and rotation in that parent's frame. */
export interface Pose {
  parent: Object3D
  position: Vector3
  quaternion: Quaternion
}

export function getBldc(ctx: SimContext): BldcBenches {
  const { bldc } = ctx.world
  if (!bldc) throw new Error("This is not the BLDC controller line")
  return bldc
}

export function getBldcParts(
  params: { unitIndex: number },
  ctx: SimContext,
): BldcUnitParts {
  const parts = getBldc(ctx).unitParts[params.unitIndex]
  if (!parts)
    throw new Error(`The BLDC order has no unit ${params.unitIndex + 1}`)
  return parts
}

/** Put a part in its pose at once, with no motion. */
export function snapTo(object: Object3D, pose: Pose): void {
  pose.parent.add(object)
  object.position.copy(pose.position)
  object.quaternion.copy(pose.quaternion)
}

/** The screen's ribbon: flat as delivered, hanging through the lid, then folded back into J21. */
export const BLDC_RIBBON_RADIANS = {
  flat: 0,
  hanging: Math.PI / 2,
  inSocket: Math.PI / 2 + 0.6,
} as const

/** How far the base is held off the upturned lid while the ribbon goes into J21. */
const RIBBON_GAP_M = 0.03

const at = (parent: Object3D, position: Vector3, quaternion = IDENTITY) => ({
  parent,
  position: position.clone(),
  quaternion: quaternion.clone(),
})

/** Every resting place of the assembly bench, in the frame the part is attached to. */
export function getAssemblyPoses(params: {
  world: ManufacturingWorld
  bldc: BldcBenches
  parts: BldcUnitParts
  unitIndex: number
}) {
  const { world, bldc, parts } = params
  const table = world.tables.assembly_bench
  const spots = BLDC_ASSEMBLY_SPOTS
  const hole = BLDC_BOARD.mountingHoleOffsetMm
  const pcbTopY =
    BLDC_CASE.boardSeatYM + BLDC_PCB.undersideM + BLDC_PCB.thicknessM
  const knob = BLDC_BOARD.knobShaftMm
  return {
    panelOnMat: at(table, spots.snap),
    /** Rails and fillers lie lengthwise in the scrap box, a pair per panel. */
    scrap: (scrapIndex: number): Pose =>
      at(
        bldc.scrapBox,
        new Vector3(
          scrapIndex % 2 === 0 ? -0.03 : 0.04,
          0.004 + Math.floor(scrapIndex / 2) * 0.004,
          0.002 * (scrapIndex % 3),
        ),
        new Quaternion().setFromEuler(
          new Euler(0, 0.06 * ((scrapIndex % 3) - 1), 0),
        ),
      ),
    encoderRest: at(
      table,
      spots.encoderRest
        .clone()
        .add(new Vector3(params.unitIndex * 0.032, 0, 0)),
    ),
    baseOnMat: at(table, spots.work),
    boardInBase: at(parts.base.group, parts.base.boardSeat.position),
    boardScrews: [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ].map(([xSign, zSign]) =>
      at(
        parts.base.group,
        new Vector3(xSign * hole.xMm * MM, pcbTopY, zSign * hole.yMm * MM),
      ),
    ),
    lidOnMat: at(
      table,
      spots.lidWork.clone().add(new Vector3(0, -BLDC_CASE.lidBottomYM, 0)),
    ),
    screenInLid: at(parts.lid.group, parts.lid.screenSeat.position),
    doorOnLid: at(parts.lid.group, parts.lid.doorSeat.position),
    doorScrews: BLDC_DOOR_SCREWS_MM.map(([xMm, yMm]) =>
      at(parts.lid.group, new Vector3(xMm * MM, BLDC_CASE.heightM, -yMm * MM)),
    ),
    /** Roof down, resting on the door and its two screw heads. */
    lidTurnedOver: at(
      table,
      spots.lidWork
        .clone()
        .add(new Vector3(0, BLDC_CASE.heightM + M2_HEAD_M, 0)),
      BLDC_FLIPPED_QUATERNION,
    ),
    capsInLid: parts.lid.capSeats.map((seat) =>
      at(parts.lid.group, seat.position),
    ),
    /** The base held over the upturned lid; the lid's own -Y is up while it is turned over. */
    baseOverLid: at(parts.lid.group, new Vector3(0, -RIBBON_GAP_M, 0)),
    baseOnLid: at(parts.lid.group, new Vector3()),
    /** Heads flush in the base's underside, shanks up into the lid's corner posts. */
    caseScrews: BLDC_CASE_BOLTS_MM.map(([xMm, yMm]) =>
      at(
        parts.base.group,
        new Vector3(xMm * MM, M2_HEAD_M, -yMm * MM),
        BLDC_FLIPPED_QUATERNION,
      ),
    ),
    lidOnBase: at(parts.base.group, new Vector3()),
    knobOnShaft: at(
      parts.base.group,
      new Vector3(knob.xMm * MM, BLDC_CASE.knobBottomYM, -knob.yMm * MM),
    ),
    inFinishedTray: (slotIndex: number): Pose =>
      at(
        world.finishedRack.group,
        world.finishedRack.slots[slotIndex].position,
      ),
  }
}

/** Where the controller sits for its test, and the tray it leaves in. */
export function getTestPoses(world: ManufacturingWorld) {
  return {
    onTestMat: at(world.tables.qc_bench, BLDC_QC_SPOTS.test),
    inPassedTray: (slotIndex: number): Pose =>
      at(world.readyRack.group, world.readyRack.slots[slotIndex].position),
  }
}

/** Where the controller and its cable lie in the mailer, and where the mailer goes. */
export function getPackPoses(params: {
  world: ManufacturingWorld
  bldc: BldcBenches
  parts: BldcUnitParts
}) {
  const { world, bldc, parts } = params
  const floorY = WHITE_MAILER_BOX.boardThicknessM
  return {
    boxOnBench: at(world.tables.pack_out_bench, BLDC_PACK_SPOTS.packing),
    controllerInBox: at(parts.box.group, new Vector3(-0.03, floorY, 0)),
    cableInBox: at(parts.box.group, new Vector3(0.056, floorY, 0)),
    boxInTote: (slotIndex: number): Pose =>
      at(world.packingTote.group, world.packingTote.slots[slotIndex].position),
    boxInOutboundTote: (slotIndex: number): Pose =>
      at(bldc.outboundTote.group, bldc.outboundTote.slots[slotIndex].position),
  }
}
