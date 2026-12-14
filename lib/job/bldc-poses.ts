import { BLDC_BOARD, BLDC_ENCODER_BOARD } from "lib/models/bldc-board-layout"
import { BLDC_PCB } from "lib/models/bldc-controller-pcb"
import {
  BLDC_CASE,
  BLDC_CASE_BOLTS_MM,
  BLDC_DOOR_SCREWS_MM,
} from "lib/models/bldc-enclosure"
import {
  ENCODER_HOLDER,
  MAGNET_CAP,
  MOTOR_NEST,
  OUTRUNNER,
} from "lib/models/outrunner-motor"
import { WHITE_MAILER_BOX } from "lib/models/white-mailer-box"
import type { SimContext } from "lib/simulation/sim-context"
import {
  BLDC_ASSEMBLY_SPOTS,
  BLDC_ENCODER_PLUG_STOW,
  BLDC_FLIPPED_QUATERNION,
  BLDC_PACK_SPOTS,
  BLDC_QC_SPOTS,
  BLDC_REAR_PLUG_REST_QUATERNION,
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

/** In a tray pocket the controller lies to the left and its motor stands to the right. */
const CONTROLLER_IN_POCKET = new Vector3(-0.03, 0, 0)
const MOTOR_IN_POCKET = new Vector3(0.062, ENCODER_HOLDER.standHeightM, -0.012)
/** The motor standing in the mailer, turned so its leads run along the box's end. */
const HALF_TURN = new Quaternion().setFromEuler(new Euler(0, Math.PI, 0))
/** A disc magnet standing on its edge: its flat faces, the poles, look sideways. */
const ON_EDGE = new Quaternion().setFromEuler(new Euler(0, 0, Math.PI / 2))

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
        world.finishedRack.slots[slotIndex].position
          .clone()
          .add(CONTROLLER_IN_POCKET),
      ),
  }
}

/**
 * Every resting place of the motor and its encoder parts. The motor is built
 * base-up in the nest, so each part goes on from above; turned back over, it
 * stands on the holder's two walls.
 */
export function getMotorPoses(params: {
  world: ManufacturingWorld
  parts: BldcUnitParts
}) {
  const { world, parts } = params
  const table = world.tables.assembly_bench
  const spots = BLDC_ASSEMBLY_SPOTS
  const { motor, holder } = parts
  const encoderBoard = parts.panel.encoderBoard.group
  return {
    /** Can down in the pocket, base up. */
    motorInNest: at(
      table,
      spots.motorNest
        .clone()
        .add(
          new Vector3(
            0,
            MOTOR_NEST.heightM -
              MOTOR_NEST.pocketDepthM +
              OUTRUNNER.bodyHeightM,
            0,
          ),
        ),
      BLDC_FLIPPED_QUATERNION,
    ),
    holderOnMotor: at(motor.group, new Vector3()),
    /** Heads on the plate's lower face, shanks up into the motor's base. */
    motorScrews: [
      [OUTRUNNER.screwOffsetXM, 0],
      [-OUTRUNNER.screwOffsetXM, 0],
      [0, OUTRUNNER.screwOffsetZM],
      [0, -OUTRUNNER.screwOffsetZM],
    ].map(([x, z]) =>
      at(
        holder.group,
        new Vector3(x, -ENCODER_HOLDER.plateM, z),
        BLDC_FLIPPED_QUATERNION,
      ),
    ),
    /** Slot mouth up, on the mat. */
    capOnMat: at(table, spots.capWork, BLDC_FLIPPED_QUATERNION),
    magnetInCap: at(
      parts.magnetCap,
      new Vector3(0, -MAGNET_CAP.magnetCenterBelowBaseM, 0),
      ON_EDGE,
    ),
    /** Glued to the shaft's end, so it turns with the rotor. */
    capOnShaft: at(motor.rotor, new Vector3()),
    encoderOnHolder: at(
      holder.group,
      holder.boardSeat.position,
      holder.boardSeat.quaternion,
    ),
    /** Heads on the board's underside, shanks through its holes into the posts. */
    encoderScrews: BLDC_ENCODER_BOARD.mountingHolesMm.map(([xMm, yMm]) =>
      at(
        encoderBoard,
        new Vector3(xMm * MM, 0, -yMm * MM),
        BLDC_FLIPPED_QUATERNION,
      ),
    ),
    /** The controller-end plug of the encoder cable, tucked in front of the holder. */
    encoderPlugStowed: at(
      motor.group,
      BLDC_ENCODER_PLUG_STOW,
      BLDC_REAR_PLUG_REST_QUATERNION,
    ),
    inFinishedTray: (slotIndex: number): Pose =>
      at(
        world.finishedRack.group,
        world.finishedRack.slots[slotIndex].position
          .clone()
          .add(MOTOR_IN_POCKET),
      ),
  }
}

/** Where the controller and its motor sit for the test, and the tray they leave in. */
export function getTestPoses(world: ManufacturingWorld) {
  const table = world.tables.qc_bench
  const slot = (slotIndex: number) =>
    world.readyRack.slots[slotIndex].position.clone()
  return {
    onTestMat: at(table, BLDC_QC_SPOTS.test),
    motorOnTestMat: at(
      table,
      BLDC_QC_SPOTS.motor
        .clone()
        .add(new Vector3(0, ENCODER_HOLDER.standHeightM, 0)),
    ),
    inPassedTray: (slotIndex: number): Pose =>
      at(world.readyRack.group, slot(slotIndex).add(CONTROLLER_IN_POCKET)),
    motorInPassedTray: (slotIndex: number): Pose =>
      at(world.readyRack.group, slot(slotIndex).add(MOTOR_IN_POCKET)),
  }
}

/** Where the controller, its motor and the cable lie in the mailer, and where the mailer goes. */
export function getPackPoses(params: {
  world: ManufacturingWorld
  bldc: BldcBenches
  parts: BldcUnitParts
}) {
  const { world, bldc, parts } = params
  const floorY = WHITE_MAILER_BOX.boardThicknessM
  return {
    boxOnBench: at(world.tables.pack_out_bench, BLDC_PACK_SPOTS.packing),
    controllerInBox: at(parts.box.group, new Vector3(-0.036, floorY, 0)),
    /** At the right end, leads running back along the end wall. */
    motorInBox: at(
      parts.box.group,
      new Vector3(0.045, floorY + ENCODER_HOLDER.standHeightM, 0.03),
      HALF_TURN,
    ),
    /** The coiled USB-C cable lies on the controller's lid, clear of the knob. */
    cableInBox: at(
      parts.box.group,
      new Vector3(-0.056, floorY + BLDC_CASE.heightM, -0.008),
    ),
    boxInTote: (slotIndex: number): Pose =>
      at(world.packingTote.group, world.packingTote.slots[slotIndex].position),
    boxInOutboundTote: (slotIndex: number): Pose =>
      at(bldc.outboundTote.group, bldc.outboundTote.slots[slotIndex].position),
  }
}
