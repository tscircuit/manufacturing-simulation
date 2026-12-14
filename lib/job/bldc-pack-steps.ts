import {
  getPackingFocusPoint,
  getShipReadyFocusPoint,
} from "lib/job/bench-frames"
import { place } from "lib/job/bldc-motions"
import { getBldc, getBldcParts, getPackPoses, snapTo } from "lib/job/bldc-poses"
import { getOccupants, releaseSlot, reserveSlot } from "lib/job/container-slots"
import type { JobStage, JobStep, UnitParams } from "lib/job/job-step"
import { openOrCloseLid } from "lib/job/pack-out-steps"
import { SHIP_CLOSE_UP } from "lib/job/ship-ready-steps"
import { OUTBOUND_SPOT, STATIONS } from "lib/layout/station-layout"
import { WHITE_MAILER_BOX } from "lib/models/white-mailer-box"
import type { SimContext } from "lib/simulation/sim-context"
import { playCue } from "lib/simulation/sound-cues"
import { pickUpInFront, setDownFromCarry } from "lib/tasks/carry-motions"
import type { SimTask } from "lib/tasks/coroutines"
import {
  grabObject,
  liftAndPlace,
  releaseHand,
  walkTo,
} from "lib/tasks/operator-motions"
import { Vector3 } from "three"

const PACK_CLOSE_UP = {
  azimuthRadians: 1.2,
  elevationRadians: 0.95,
  distanceM: 0.7,
}
/** High enough to clear the tote's rim with a box in hand. */
const TOTE_LIFT_M = 0.34

const unitName = (params: UnitParams) => `Controller ${params.unitIndex + 1}`

function posesOf(params: UnitParams, ctx: SimContext) {
  const bldc = getBldc(ctx)
  const parts = getBldcParts(params, ctx)
  return { bldc, parts, poses: getPackPoses({ world: ctx.world, bldc, parts }) }
}

function* intoMailer(params: UnitParams, ctx: SimContext): SimTask {
  const { parts, poses } = posesOf(params, ctx)
  const { leftHand, rightHand } = ctx.operator
  const { box } = parts
  ctx.statusText = `${unitName(params)}: a plain mailer from the stack`
  yield* grabObject({
    hand: leftHand,
    object: box.group,
    localGripPoint: new Vector3(0, WHITE_MAILER_BOX.heightM, 0),
    fingerCurl: 0.6,
    durationSeconds: 0.7,
  })
  yield* liftAndPlace(
    {
      object: box.group,
      hand: leftHand,
      parent: poses.boxOnBench.parent,
      localPosition: poses.boxOnBench.position,
      localQuaternion: poses.boxOnBench.quaternion,
      liftHeightM: 0.06,
      travelSeconds: 0.9,
    },
    ctx,
  )
  yield* releaseHand(leftHand)
  yield* openOrCloseLid({ box, hand: rightHand, isOpening: true })

  releaseSlot({ container: ctx.world.readyRack, unitIndex: params.unitIndex })
  ctx.statusText = `${unitName(params)}: the controller into the mailer`
  yield* place(
    {
      object: parts.base.group,
      pose: poses.controllerInBox,
      hand: rightHand,
      gripPoint: new Vector3(0.043, 0.02, 0.02),
      seconds: 1.3,
      arcHeightM: 0.14,
    },
    ctx,
  )
  ctx.statusText = `${unitName(params)}: its motor beside it, leads along the end of the box`
  yield* place(
    {
      object: parts.motor.group,
      pose: poses.motorInBox,
      hand: rightHand,
      gripPoint: new Vector3(0, 0.014, 0.012),
      seconds: 1.3,
      arcHeightM: 0.14,
    },
    ctx,
  )
  ctx.statusText = `${unitName(params)}: a USB-C cable on top of the controller`
  yield* place(
    {
      object: parts.usbCable,
      pose: poses.cableInBox,
      hand: leftHand,
      gripPoint: new Vector3(0, 0.005, 0),
      seconds: 1.1,
      arcHeightM: 0.14,
    },
    ctx,
  )
}

function* closeAndIntoTote(params: UnitParams, ctx: SimContext): SimTask {
  const { parts, poses } = posesOf(params, ctx)
  const { rightHand } = ctx.operator
  const { box } = parts
  ctx.statusText = `${unitName(params)}: closing the mailer`
  yield* openOrCloseLid({ box, hand: rightHand, isOpening: false })
  playCue("box_close", ctx)
  const slotIndex = reserveSlot({
    container: ctx.world.packingTote,
    unitIndex: params.unitIndex,
  })
  ctx.statusText = `${unitName(params)}: boxed, into the tote`
  yield* grabObject({
    hand: rightHand,
    object: box.group,
    localGripPoint: new Vector3(0, WHITE_MAILER_BOX.heightM, 0),
    fingerCurl: 0.6,
    durationSeconds: 0.6,
  })
  const pose = poses.boxInTote(slotIndex)
  yield* liftAndPlace(
    {
      object: box.group,
      hand: rightHand,
      parent: pose.parent,
      localPosition: pose.position,
      localQuaternion: pose.quaternion,
      liftHeightM: TOTE_LIFT_M,
      travelSeconds: 1,
    },
    ctx,
  )
  yield* releaseHand(rightHand)
}

/** Put a tested unit in its closed mailer in the tote at once. */
export function packBldcUnitInstantly(
  params: UnitParams,
  ctx: SimContext,
): void {
  const { parts, poses } = posesOf(params, ctx)
  const { world } = ctx
  releaseSlot({ container: world.readyRack, unitIndex: params.unitIndex })
  snapTo(parts.base.group, poses.controllerInBox)
  snapTo(parts.motor.group, poses.motorInBox)
  snapTo(parts.usbCable, poses.cableInBox)
  const slotIndex = reserveSlot({
    container: world.packingTote,
    unitIndex: params.unitIndex,
  })
  snapTo(parts.box.group, poses.boxInTote(slotIndex))
  const unit = world.units[params.unitIndex]
  unit.stage = "packed"
  unit.nextStepIndex = 0
}

const packFocus: JobStep["getFocusPoint"] = (_params, ctx) =>
  getPackingFocusPoint(ctx)

/**
 * Pack-out of a tested controller: a plain mailer with the controller, its
 * motor with the encoder on it, and a USB-C cable. The real packaging for this board is not decided yet; this is
 * the kit's mailer without its foam, standing in for it.
 */
export const BLDC_PACK_STAGE: JobStage = {
  label: "Pack-out",
  isPerUnit: true,
  steps: [
    {
      label: "Controller, motor and cable into a mailer",
      station: STATIONS.packOut,
      closeUpView: PACK_CLOSE_UP,
      getFocusPoint: packFocus,
      run: intoMailer,
    },
    {
      label: "Close the mailer, into the tote",
      station: STATIONS.packOutLabels,
      closeUpView: { ...PACK_CLOSE_UP, distanceM: 0.9 },
      getFocusPoint: packFocus,
      run: closeAndIntoTote,
    },
  ],
}

function* intoOutboundTote(params: UnitParams, ctx: SimContext): SimTask {
  const { bldc, parts, poses } = posesOf(params, ctx)
  const { rightHand } = ctx.operator
  releaseSlot({ container: ctx.world.packingTote, unitIndex: params.unitIndex })
  const slotIndex = reserveSlot({
    container: bldc.outboundTote,
    unitIndex: params.unitIndex,
  })
  ctx.statusText = `${unitName(params)}: its mailer into the outbound tote`
  yield* grabObject({
    hand: rightHand,
    object: parts.box.group,
    localGripPoint: new Vector3(0, WHITE_MAILER_BOX.heightM, 0),
    fingerCurl: 0.6,
    durationSeconds: 0.6,
  })
  const pose = poses.boxInOutboundTote(slotIndex)
  yield* liftAndPlace(
    {
      object: parts.box.group,
      hand: rightHand,
      parent: pose.parent,
      localPosition: pose.position,
      localQuaternion: pose.quaternion,
      liftHeightM: TOTE_LIFT_M,
      travelSeconds: 0.9,
    },
    ctx,
  )
  yield* releaseHand(rightHand)
}

const shipFocus: JobStep["getFocusPoint"] = (_params, ctx) =>
  getShipReadyFocusPoint(ctx)

/** Ship-ready: each boxed controller moves from the line's tote into the outbound one. */
export const BLDC_SHIP_STAGE: JobStage = {
  label: "Ship-ready",
  isPerUnit: true,
  steps: [
    {
      label: "Mailer into the outbound tote",
      station: STATIONS.shipReady,
      closeUpView: SHIP_CLOSE_UP,
      getFocusPoint: shipFocus,
      run: intoOutboundTote,
    },
  ],
}

/** Once every controller is boxed: carry the outbound tote to the door. */
function* toteToTheDoor(_params: UnitParams, ctx: SimContext): SimTask {
  const { world } = ctx
  const { outboundTote } = getBldc(ctx)
  const boxCount = getOccupants(outboundTote).length
  ctx.statusText = `Picking up the outbound tote: ${boxCount} boxed ${boxCount === 1 ? "controller" : "controllers"}`
  yield* pickUpInFront(
    {
      item: outboundTote.group,
      leftGrip: outboundTote.leftHandle,
      rightGrip: outboundTote.rightHandle,
    },
    ctx,
  )
  ctx.statusText = "Carrying the boxed controllers to the door"
  yield* walkTo(
    {
      x: OUTBOUND_SPOT.xM - 0.55,
      z: OUTBOUND_SPOT.zM,
      finalCcwYawRadians: Math.PI / 2,
    },
    ctx,
  )
  yield* setDownFromCarry(
    {
      item: outboundTote.group,
      toParent: world.root,
      toPosition: new Vector3(OUTBOUND_SPOT.xM, 0, OUTBOUND_SPOT.zM),
    },
    ctx,
  )
  for (const unit of world.units)
    if (unit.stage === "in_carton") unit.stage = "shipped"
  world.isCartonShipped = true
  ctx.statusText = `${boxCount} boxed ${boxCount === 1 ? "controller" : "controllers"} at the door`
}

export const BLDC_TOTE_TO_DOOR_STEP: JobStep = {
  label: "Outbound tote to the door",
  station: STATIONS.shipReady,
  closeUpView: { ...SHIP_CLOSE_UP, distanceM: 1.5 },
  getFocusPoint: (_params, ctx) =>
    getBldc(ctx).outboundTote.group.getWorldPosition(new Vector3()),
  run: toteToTheDoor,
}
