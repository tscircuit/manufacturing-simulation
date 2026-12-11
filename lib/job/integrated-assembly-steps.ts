import {
  ASSEMBLY_CLOSE_UP,
  driveLongScrewsTo,
  loadMotorIntoJig,
  plugInMotorCable,
  rackFinishedAssembly,
  removeStockScrews,
} from "lib/job/assembly-bench-steps"
import { getJigFocusPoint } from "lib/job/bench-frames"
import { isEnclosureAtAssembly } from "lib/job/enclosure-and-booklet-steps"
import type { JobStage, JobStep, UnitParams } from "lib/job/job-step"
import { getUnitInOrder } from "lib/job/shopify-orders"
import { STATIONS } from "lib/layout/station-layout"
import {
  ENCLOSURE_TRAY_HEIGHT_M,
  MOTOR_ENCLOSURE,
} from "lib/models/motor-enclosure"
import { NEMA17 } from "lib/models/nema17-motor"
import { FORWARD_FINGER_DIRECTION } from "lib/operator/operator-body"
import type { SimContext } from "lib/simulation/sim-context"
import { type SimTask, waitSeconds } from "lib/tasks/coroutines"
import { grabObject, moveObject, releaseHand } from "lib/tasks/operator-motions"
import { IDENTITY_QUATERNION } from "lib/world/bench-spots"
import { type Group, Vector3 } from "three"

/** Where the enclosure parts and board sit on the motor, in motor coordinates. */
export const ENCLOSURE_TRAY_ON_MOTOR = new Vector3(0, NEMA17.backfaceHeightM, 0)
export const PCB_IN_ENCLOSURE = new Vector3(
  0,
  NEMA17.backfaceHeightM + MOTOR_ENCLOSURE.pcbAboveBackfaceM,
  0,
)
export const ENCLOSURE_COVER_ON_MOTOR = new Vector3(
  0,
  NEMA17.backfaceHeightM + ENCLOSURE_TRAY_HEIGHT_M,
  0,
)
/** The bolt heads sit in the cover's pockets, flush with its top. */
export const ENCLOSURE_BOLT_SEAT_Y_M =
  NEMA17.backfaceHeightM + ENCLOSURE_TRAY_HEIGHT_M

function colorName(unitIndex: number): string {
  return getUnitInOrder(unitIndex).order.color === "gray"
    ? "gray PPS-CF"
    : "black HT-PLA"
}

/** Take a part from its stack and set it on the motor in the jig. */
function* seatOnMotor(
  params: {
    unitIndex: number
    part: Group
    position: Vector3
    gripPoint: Vector3
    useLeftHand: boolean
  },
  ctx: SimContext,
): SimTask {
  const unit = ctx.world.units[params.unitIndex]
  const hand = params.useLeftHand
    ? ctx.operator.leftHand
    : ctx.operator.rightHand
  hand.targetFingerDirection.copy(FORWARD_FINGER_DIRECTION)
  yield* grabObject({
    hand,
    object: params.part,
    localGripPoint: params.gripPoint,
    fingerCurl: 1,
    durationSeconds: 0.7,
  })
  yield* moveObject(
    {
      object: params.part,
      hand,
      parent: unit.motor.group,
      localPosition: params.position,
      localQuaternion: IDENTITY_QUATERNION,
      durationSeconds: 1,
      arcHeightM: 0.08,
    },
    ctx,
  )
  yield* waitSeconds(0.25)
  yield* releaseHand(hand)
}

function* fitEnclosureTray(params: UnitParams, ctx: SimContext): SimTask {
  const unit = ctx.world.units[params.unitIndex]
  const tray = unit.enclosureTray
  if (!tray) throw new Error("No enclosure tray for this unit")
  ctx.statusText = `Unit ${params.unitIndex + 1}: a ${colorName(params.unitIndex)} enclosure tray onto the back face`
  yield* seatOnMotor(
    {
      unitIndex: params.unitIndex,
      part: tray,
      position: ENCLOSURE_TRAY_ON_MOTOR,
      gripPoint: new Vector3(0, ENCLOSURE_TRAY_HEIGHT_M, 0.02),
      useLeftHand: false,
    },
    ctx,
  )
}

function* fitBoardInTray(params: UnitParams, ctx: SimContext): SimTask {
  const unit = ctx.world.units[params.unitIndex]
  ctx.statusText = `Unit ${params.unitIndex + 1}: controller board into the tray, USB-C ports to the openings`
  yield* seatOnMotor(
    {
      unitIndex: params.unitIndex,
      part: unit.pcb.group,
      position: PCB_IN_ENCLOSURE,
      gripPoint: new Vector3(0, 0.002, 0.02),
      useLeftHand: true,
    },
    ctx,
  )
}

function* closeEnclosureCover(params: UnitParams, ctx: SimContext): SimTask {
  const unit = ctx.world.units[params.unitIndex]
  const cover = unit.enclosureCover
  if (!cover) throw new Error("No enclosure cover for this unit")
  ctx.statusText = `Unit ${params.unitIndex + 1}: the flat-top cover over the board`
  yield* seatOnMotor(
    {
      unitIndex: params.unitIndex,
      part: cover.group,
      position: ENCLOSURE_COVER_ON_MOTOR,
      gripPoint: new Vector3(0, MOTOR_ENCLOSURE.coverThicknessM, 0.02),
      useLeftHand: false,
    },
    ctx,
  )
}

const jigFocus: JobStep["getFocusPoint"] = (_params, ctx) =>
  getJigFocusPoint(ctx)

/**
 * Assembly for the motor with the integrated controller: the kit's motor, jig
 * and screw swap, with the board in a printed enclosure instead of on a
 * spacer, and the four long bolts through the cover.
 */
export const INTEGRATED_ASSEMBLY_STAGE: JobStage = {
  label: "Assembly",
  isPerUnit: true,
  steps: [
    {
      label: "Load a motor in the jig",
      station: STATIONS.assembly,
      closeUpView: { ...ASSEMBLY_CLOSE_UP, distanceM: 0.95 },
      getFocusPoint: jigFocus,
      run: loadMotorIntoJig,
    },
    {
      label: "Remove 4 stock screws to the used bin",
      station: STATIONS.assembly,
      closeUpView: { ...ASSEMBLY_CLOSE_UP, distanceM: 0.65 },
      getFocusPoint: jigFocus,
      run: removeStockScrews,
    },
    {
      label: "Enclosure tray onto the back face",
      station: STATIONS.assembly,
      closeUpView: { ...ASSEMBLY_CLOSE_UP, distanceM: 0.65 },
      getFocusPoint: jigFocus,
      run: fitEnclosureTray,
      getBlocker: ({ unitIndex }, ctx) =>
        isEnclosureAtAssembly(unitIndex, ctx)
          ? null
          : `Unit ${unitIndex + 1}'s enclosure is still on the P2S or H2S. Collect the printed enclosures first.`,
    },
    {
      label: "Controller board into the tray",
      station: STATIONS.assembly,
      closeUpView: ASSEMBLY_CLOSE_UP,
      getFocusPoint: jigFocus,
      run: fitBoardInTray,
    },
    {
      label: "Close the enclosure cover",
      station: STATIONS.assembly,
      closeUpView: ASSEMBLY_CLOSE_UP,
      getFocusPoint: jigFocus,
      run: closeEnclosureCover,
    },
    {
      label: "Drive 4 long bolts through the cover",
      station: STATIONS.assembly,
      closeUpView: { ...ASSEMBLY_CLOSE_UP, distanceM: 0.65 },
      getFocusPoint: jigFocus,
      run: (params, ctx) =>
        driveLongScrewsTo(
          {
            ...params,
            seatYM: ENCLOSURE_BOLT_SEAT_Y_M,
            throughLabel: "the cover, board and tray",
          },
          ctx,
        ),
    },
    {
      label: "Plug in the motor cable loop",
      station: STATIONS.assembly,
      closeUpView: {
        azimuthRadians: 2.0,
        elevationRadians: 0.4,
        distanceM: 0.45,
      },
      getFocusPoint: jigFocus,
      run: plugInMotorCable,
    },
    {
      label: "Rack the finished motor",
      station: STATIONS.assembly,
      closeUpView: { ...ASSEMBLY_CLOSE_UP, distanceM: 0.95 },
      getFocusPoint: jigFocus,
      run: rackFinishedAssembly,
    },
  ],
}
