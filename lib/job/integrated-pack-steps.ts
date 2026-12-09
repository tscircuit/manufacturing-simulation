import { getPackingFocusPoint } from "lib/job/bench-frames"
import { getOccupants, releaseSlot, reserveSlot } from "lib/job/container-slots"
import type { JobStage, JobStep, UnitParams } from "lib/job/job-step"
import { takeNextFromSheets, takeNextLabel } from "lib/job/label-stock"
import { openOrCloseLid } from "lib/job/pack-out-steps"
import {
  describeOrder,
  getUnitInOrder,
  type UnitInOrder,
} from "lib/job/shopify-orders"
import { OUTBOUND_SPOT, STATIONS } from "lib/layout/station-layout"
import { THERMAL_PRINTER } from "lib/models/thermal-printer"
import { TPU_INSERT } from "lib/models/tpu-insert"
import { WHITE_MAILER_BOX } from "lib/models/white-mailer-box"
import type { OperatorHand } from "lib/operator/create-operator"
import type { SimContext } from "lib/simulation/sim-context"
import { playCue } from "lib/simulation/sound-cues"
import { pickUpInFront, setDownFromCarry } from "lib/tasks/carry-motions"
import { type SimTask, tween, waitSeconds } from "lib/tasks/coroutines"
import {
  grabObject,
  liftAndPlace,
  moveObject,
  releaseHand,
  walkTo,
} from "lib/tasks/operator-motions"
import {
  IDENTITY_QUATERNION,
  INTEGRATED_BENCH_SPOTS,
  PACK_OUT_BENCH_SPOTS,
} from "lib/world/bench-spots"
import type { IntegratedBenches } from "lib/world/integrated-benches"
import { type Group, type Object3D, Quaternion, Vector3 } from "three"

const PACK_CLOSE_UP = {
  azimuthRadians: 1.2,
  elevationRadians: 0.95,
  distanceM: 0.7,
}
const SHIP_CLOSE_UP = {
  azimuthRadians: 1.1,
  elevationRadians: 0.8,
  distanceM: 0.85,
}
const BOX_FLOOR_M = WHITE_MAILER_BOX.boardThicknessM
/** Where a box sits on the ship-ready bench while its FedEx label goes on. */
const SHIP_WORK_SPOT = new Vector3(0.22, PACK_OUT_BENCH_SPOTS.packing.y, 0.24)
/** The FedEx label turned so its 6" runs along the lid. */
const FEDEX_ON_LID_QUATERNION = new Quaternion().setFromAxisAngle(
  new Vector3(0, 1, 0),
  Math.PI / 2,
)
const TOTE_LIFT_M = 0.34

function getIntegrated(ctx: SimContext): IntegratedBenches {
  const { integrated } = ctx.world
  if (!integrated) throw new Error("This line has no Shopify orders")
  return integrated
}

function orderOf(params: UnitParams): UnitInOrder {
  return getUnitInOrder(params.unitIndex)
}

/** "#1045 motor 2 of 3". */
function motorOfOrder(params: UnitParams): string {
  const { order, positionInOrder } = orderOf(params)
  return `${order.orderNumber} motor ${positionInOrder + 1} of ${order.motorCount}`
}

/** Peel a label or sticker off its sheet and press it onto a spot. */
function* peelAndPress(
  params: {
    item: Group
    hand: OperatorHand
    parent: Object3D
    position: Vector3
    quaternion: Quaternion
    gripPoint: Vector3
    outward: Vector3
  },
  ctx: SimContext,
): SimTask {
  const { item, hand } = params
  yield* grabObject({
    hand,
    object: item,
    localGripPoint: params.gripPoint,
    fingerCurl: 1,
    durationSeconds: 0.6,
  })
  yield* moveObject(
    {
      object: item,
      hand,
      parent: params.parent,
      localPosition: params.position.clone().add(params.outward),
      localQuaternion: params.quaternion,
      durationSeconds: 0.9,
      arcHeightM: 0.06,
    },
    ctx,
  )
  yield* moveObject(
    {
      object: item,
      hand,
      parent: params.parent,
      localPosition: params.position,
      localQuaternion: params.quaternion,
      durationSeconds: 0.3,
    },
    ctx,
  )
  playCue("label_press", ctx)
  yield* releaseHand(hand)
}

/** The order's insert pair is at pack-out (or already in its box). */
function hasInsertAtPackOut(params: UnitParams, ctx: SimContext): boolean {
  const state = getIntegrated(ctx).tpuInserts[orderOf(params).orderIndex]
  return state.isPrinted && state.printer === null
}

/** First motor of an order: a mailer off the stack, opened, the lower TPU half in. */
function* openOrderBox(params: UnitParams, ctx: SimContext): SimTask {
  const placement = orderOf(params)
  if (!placement.isFirstInOrder) {
    ctx.statusText = `${motorOfOrder(params)}: its box is already open`
    return
  }
  const { world, operator } = ctx
  const { box } = world.units[params.unitIndex]
  const { insert } = getIntegrated(ctx).tpuInserts[placement.orderIndex]
  const bench = world.tables.pack_out_bench
  ctx.statusText = `Order ${describeOrder(placement.order)}: a mailer off the stack`
  yield* grabObject({
    hand: operator.leftHand,
    object: box.group,
    localGripPoint: new Vector3(
      0,
      WHITE_MAILER_BOX.heightM * 0.6,
      WHITE_MAILER_BOX.widthM / 2,
    ),
    fingerCurl: 0.6,
    durationSeconds: 0.8,
  })
  yield* liftAndPlace(
    {
      object: box.group,
      hand: operator.leftHand,
      parent: bench,
      localPosition: PACK_OUT_BENCH_SPOTS.packing,
      localQuaternion: IDENTITY_QUATERNION,
      liftHeightM: 0.05,
    },
    ctx,
  )
  yield* releaseHand(operator.leftHand)
  yield* openOrCloseLid({ box, hand: operator.leftHand, isOpening: true })
  ctx.statusText = `Order ${placement.order.orderNumber}: the lower TPU cradle for ${placement.order.motorCount} into the box`
  yield* grabObject({
    hand: operator.rightHand,
    object: insert.lower,
    localGripPoint: new Vector3(0, TPU_INSERT.halfHeightM, 0.04),
    fingerCurl: 0.8,
    durationSeconds: 0.7,
  })
  yield* moveObject(
    {
      object: insert.lower,
      hand: operator.rightHand,
      parent: box.group,
      localPosition: new Vector3(0, BOX_FLOOR_M, 0),
      localQuaternion: IDENTITY_QUATERNION,
      durationSeconds: 1.1,
      arcHeightM: 0.1,
    },
    ctx,
  )
  yield* releaseHand(operator.rightHand)
}

/** Each motor: the colour lid sticker on the enclosure cover, square to the edges. */
function* applyLidSticker(params: UnitParams, ctx: SimContext): SimTask {
  const unit = ctx.world.units[params.unitIndex]
  const cover = unit.enclosureCover
  if (!cover) throw new Error("This motor has no enclosure cover")
  const sticker = takeNextFromSheets(getIntegrated(ctx).lidStickerSheets)
  if (!sticker) throw new Error("No lid stickers left")
  unit.lidSticker = sticker
  ctx.statusText = `${motorOfOrder(params)}: lid sticker on the enclosure, USB edge up`
  yield* peelAndPress(
    {
      item: sticker,
      hand: ctx.operator.rightHand,
      parent: cover.group,
      position: cover.stickerSpot.position,
      quaternion: IDENTITY_QUATERNION,
      gripPoint: new Vector3(0, 0.001, 0.018),
      outward: new Vector3(0, 0.012, 0),
    },
    ctx,
  )
}

/** Each motor: out of the ready rack, laid in its cradle in the order's insert. */
function* motorIntoCradle(params: UnitParams, ctx: SimContext): SimTask {
  const { world, operator } = ctx
  const unit = world.units[params.unitIndex]
  const placement = orderOf(params)
  const { insert } = getIntegrated(ctx).tpuInserts[placement.orderIndex]
  const spot = insert.motorSpots[placement.positionInOrder]
  releaseSlot({ container: world.readyRack, unitIndex: params.unitIndex })
  ctx.statusText = `${motorOfOrder(params)}: into its TPU cradle, shaft and cable loop in their recesses`
  yield* grabObject({
    hand: operator.rightHand,
    object: unit.motor.group,
    localGripPoint: new Vector3(0, 0.03, 0.021),
    fingerCurl: 0.6,
    durationSeconds: 0.7,
  })
  yield* moveObject(
    {
      object: unit.motor.group,
      hand: operator.rightHand,
      parent: insert.lower,
      localPosition: spot.position,
      localQuaternion: spot.quaternion,
      durationSeconds: 1.3,
      arcHeightM: 0.1,
    },
    ctx,
  )
  yield* releaseHand(operator.rightHand)
}

/** Last motor of an order: the upper TPU half, the booklet, close, and the box label. */
function* closeOrderBox(params: UnitParams, ctx: SimContext): SimTask {
  const placement = orderOf(params)
  if (!placement.isLastInOrder) {
    ctx.statusText = `${motorOfOrder(params)}: more motors to go in this box`
    return
  }
  const { world, operator } = ctx
  const integrated = getIntegrated(ctx)
  const unit = world.units[params.unitIndex]
  const { box } = unit
  const { insert } = integrated.tpuInserts[placement.orderIndex]
  ctx.statusText = `Order ${placement.order.orderNumber}: the upper TPU cradle on top`
  yield* grabObject({
    hand: operator.rightHand,
    object: insert.upper,
    localGripPoint: new Vector3(0, TPU_INSERT.halfHeightM, 0.04),
    fingerCurl: 0.8,
    durationSeconds: 0.7,
  })
  yield* moveObject(
    {
      object: insert.upper,
      hand: operator.rightHand,
      parent: box.group,
      localPosition: new Vector3(0, BOX_FLOOR_M + TPU_INSERT.halfHeightM, 0),
      localQuaternion: IDENTITY_QUATERNION,
      durationSeconds: 1.1,
      arcHeightM: 0.1,
    },
    ctx,
  )
  yield* releaseHand(operator.rightHand)

  const booklet = integrated.booklets.pop()
  if (!booklet) throw new Error("No booklets left")
  unit.booklet = booklet
  ctx.statusText = `Order ${placement.order.orderNumber}: the instruction booklet on top`
  yield* grabObject({
    hand: operator.leftHand,
    object: booklet,
    localGripPoint: new Vector3(0, 0.001, 0.04),
    fingerCurl: 1,
    durationSeconds: 0.6,
  })
  yield* moveObject(
    {
      object: booklet,
      hand: operator.leftHand,
      parent: box.group,
      localPosition: new Vector3(
        0,
        BOX_FLOOR_M + 2 * TPU_INSERT.halfHeightM + 0.0004,
        0,
      ),
      localQuaternion: IDENTITY_QUATERNION,
      durationSeconds: 0.9,
      arcHeightM: 0.08,
    },
    ctx,
  )
  yield* releaseHand(operator.leftHand)

  ctx.statusText = `Order ${placement.order.orderNumber}: closing the lid and tucking the front`
  playCue("box_close", ctx)
  yield* openOrCloseLid({ box, hand: operator.leftHand, isOpening: false })

  const label = takeNextLabel(world)
  if (!label) throw new Error("No box labels left at pack-out")
  unit.label = label
  ctx.statusText = `Order ${placement.order.orderNumber}: the 2×4 box label on the front`
  yield* peelAndPress(
    {
      item: label,
      hand: operator.rightHand,
      parent: box.group,
      position: box.frontLabelSpot.position,
      quaternion: box.frontLabelSpot.quaternion,
      gripPoint: new Vector3(0, 0.001, 0.04),
      outward: new Vector3(0, 0, 0.012),
    },
    ctx,
  )
}

/** Last motor of an order: the closed box into the tote for ship-ready. */
function* orderBoxIntoTote(params: UnitParams, ctx: SimContext): SimTask {
  if (!orderOf(params).isLastInOrder) return
  const { world, operator } = ctx
  const { box } = world.units[params.unitIndex]
  const hand = operator.leftHand
  const slotIndex = reserveSlot({
    container: world.packingTote,
    unitIndex: params.unitIndex,
  })
  ctx.statusText = `Order ${orderOf(params).order.orderNumber}: packed box into the tote`
  yield* grabObject({
    hand,
    object: box.group,
    localGripPoint: new Vector3(0, WHITE_MAILER_BOX.heightM, 0),
    fingerCurl: 0.6,
    durationSeconds: 0.6,
  })
  yield* liftAndPlace(
    {
      object: box.group,
      hand,
      parent: world.packingTote.group,
      localPosition: world.packingTote.slots[slotIndex].position,
      localQuaternion: IDENTITY_QUATERNION,
      liftHeightM: TOTE_LIFT_M,
      travelSeconds: 0.8,
    },
    ctx,
  )
  yield* releaseHand(hand)
}

const packFocus: JobStep["getFocusPoint"] = (_params, ctx) =>
  getPackingFocusPoint(ctx)

/**
 * Pack-out by order: the first motor opens the box and seats the lower
 * cradle, each motor gets its lid sticker and goes into its cradle, and the
 * last one closes the box with the upper cradle, booklet and box label.
 */
export const INTEGRATED_PACK_STAGE: JobStage = {
  label: "Pack-out",
  isPerUnit: true,
  steps: [
    {
      label: "Open the order's box, lower TPU cradle in",
      station: STATIONS.packOut,
      closeUpView: PACK_CLOSE_UP,
      getFocusPoint: packFocus,
      run: openOrderBox,
      getBlocker: (params, ctx) => {
        if (!orderOf(params).isFirstInOrder) return null
        return hasInsertAtPackOut(params, ctx)
          ? null
          : `The TPU insert for ${describeOrder(orderOf(params).order)} is still on the printer. Collect it from the 3D printers.`
      },
    },
    {
      label: "Lid sticker on the enclosure",
      station: STATIONS.packOut,
      closeUpView: { ...PACK_CLOSE_UP, distanceM: 0.55 },
      getFocusPoint: (params, ctx) => {
        const cover = ctx.world.units[params.unitIndex].enclosureCover
        return cover
          ? cover.group.getWorldPosition(new Vector3())
          : getPackingFocusPoint(ctx)
      },
      run: applyLidSticker,
      getBlocker: (_params, ctx) =>
        getIntegrated(ctx).lidStickerSheets.some(
          (sheet) => sheet.labels.length > 0,
        )
          ? null
          : "No lid stickers left. Print and cut another sheet.",
    },
    {
      label: "Motor into its TPU cradle",
      station: STATIONS.packOut,
      closeUpView: PACK_CLOSE_UP,
      getFocusPoint: packFocus,
      run: motorIntoCradle,
    },
    {
      label: "Upper cradle, booklet, close, box label",
      station: STATIONS.packOut,
      closeUpView: { ...PACK_CLOSE_UP, distanceM: 0.9 },
      getFocusPoint: packFocus,
      run: closeOrderBox,
      getBlocker: (params, ctx) =>
        !orderOf(params).isLastInOrder || getIntegrated(ctx).booklets.length > 0
          ? null
          : "No booklets at pack-out. Collect them from the booklet printer.",
    },
    {
      label: "Packed box into the tote",
      station: STATIONS.packOutLabels,
      closeUpView: { ...PACK_CLOSE_UP, distanceM: 1.1 },
      getFocusPoint: packFocus,
      run: orderBoxIntoTote,
    },
  ],
}

function getShipFocusPoint(ctx: SimContext): Vector3 {
  const bench = ctx.world.tables.ship_ready_bench
  bench.updateWorldMatrix(true, false)
  return bench.localToWorld(SHIP_WORK_SPOT.clone().add(new Vector3(0, 0.08, 0)))
}

/** Last motor of an order: its box out of the tote onto the bench. */
function* boxOntoShipBench(params: UnitParams, ctx: SimContext): SimTask {
  const placement = orderOf(params)
  if (!placement.isLastInOrder) {
    ctx.statusText = `${motorOfOrder(params)}: ships in the same box`
    return
  }
  const { world, operator } = ctx
  const { box } = world.units[params.unitIndex]
  releaseSlot({ container: world.packingTote, unitIndex: params.unitIndex })
  ctx.statusText = `Order ${placement.order.orderNumber}: box out of the tote`
  yield* grabObject({
    hand: operator.rightHand,
    object: box.group,
    localGripPoint: new Vector3(0, WHITE_MAILER_BOX.heightM, 0),
    fingerCurl: 0.6,
    durationSeconds: 0.6,
  })
  yield* liftAndPlace(
    {
      object: box.group,
      hand: operator.rightHand,
      parent: world.tables.ship_ready_bench,
      localPosition: SHIP_WORK_SPOT,
      localQuaternion: IDENTITY_QUATERNION,
      liftHeightM: TOTE_LIFT_M,
      travelSeconds: 0.9,
    },
    ctx,
  )
  yield* releaseHand(operator.rightHand)
}

/** Last motor of an order: print its FedEx label on the MUNBYN and put it on the lid. */
function* applyFedexLabel(params: UnitParams, ctx: SimContext): SimTask {
  const placement = orderOf(params)
  if (!placement.isLastInOrder) return
  const { world, operator } = ctx
  const integrated = getIntegrated(ctx)
  const unit = world.units[params.unitIndex]
  const label = integrated.fedexRoll.pop()
  if (!label) throw new Error("No FedEx labels left on the roll")
  unit.shippingLabel = label
  const feedYM = THERMAL_PRINTER.slotYM + 0.001
  const feedStart = new Vector3(0, feedYM, THERMAL_PRINTER.depthM / 2 - 0.076)
  const feedEnd = new Vector3(0, feedYM, THERMAL_PRINTER.depthM / 2 + 0.076)
  ctx.statusText = `Order ${placement.order.orderNumber}: printing its 4×6 FedEx label from Shopify`
  label.visible = true
  label.position.copy(feedStart)
  label.quaternion.identity()
  playCue("label_printer", ctx)
  yield* tween({
    durationSeconds: 2.4,
    onProgress: (progress) => {
      label.position.lerpVectors(feedStart, feedEnd, progress)
    },
  })
  ctx.statusText = `Order ${placement.order.orderNumber}: FedEx label flat across the lid`
  yield* peelAndPress(
    {
      item: label,
      hand: operator.rightHand,
      parent: unit.box.lid,
      position: unit.box.shippingLabelSpot.position,
      quaternion: FEDEX_ON_LID_QUATERNION,
      gripPoint: new Vector3(0, 0.001, 0.06),
      outward: new Vector3(0, 0.015, 0),
    },
    ctx,
  )
  yield* waitSeconds(0.2)
}

/** Last motor of an order: the labelled box into the FedEx pickup tote. */
function* boxIntoPickupTote(params: UnitParams, ctx: SimContext): SimTask {
  const placement = orderOf(params)
  if (!placement.isLastInOrder) return
  const { operator } = ctx
  const { pickupTote } = getIntegrated(ctx)
  const { box } = ctx.world.units[params.unitIndex]
  const slotIndex = reserveSlot({
    container: pickupTote,
    unitIndex: params.unitIndex,
  })
  ctx.statusText = `Order ${placement.order.orderNumber}: into the FedEx pickup tote`
  yield* grabObject({
    hand: operator.rightHand,
    object: box.group,
    localGripPoint: new Vector3(0, WHITE_MAILER_BOX.heightM, 0),
    fingerCurl: 0.6,
    durationSeconds: 0.6,
  })
  yield* liftAndPlace(
    {
      object: box.group,
      hand: operator.rightHand,
      parent: pickupTote.group,
      localPosition: pickupTote.slots[slotIndex].position,
      localQuaternion: IDENTITY_QUATERNION,
      liftHeightM: TOTE_LIFT_M,
      travelSeconds: 0.9,
    },
    ctx,
  )
  yield* releaseHand(operator.rightHand)
}

const shipFocus: JobStep["getFocusPoint"] = (_params, ctx) =>
  getShipFocusPoint(ctx)

/** Ship-ready by order: each box gets its own FedEx label and waits for pickup. */
export const FEDEX_LABEL_STAGE: JobStage = {
  label: "Ship-ready",
  isPerUnit: true,
  steps: [
    {
      label: "Box out of the tote",
      station: STATIONS.shipReady,
      closeUpView: SHIP_CLOSE_UP,
      getFocusPoint: shipFocus,
      run: boxOntoShipBench,
    },
    {
      label: "Print the FedEx label, stick it on the lid",
      station: STATIONS.shipReadyLabel,
      closeUpView: { ...SHIP_CLOSE_UP, distanceM: 0.8 },
      getFocusPoint: shipFocus,
      run: applyFedexLabel,
      getBlocker: (params, ctx) =>
        !orderOf(params).isLastInOrder ||
        getIntegrated(ctx).fedexRoll.length > 0
          ? null
          : "The FedEx label roll is empty.",
    },
    {
      label: "Into the FedEx pickup tote",
      station: STATIONS.shipReady,
      closeUpView: SHIP_CLOSE_UP,
      getFocusPoint: shipFocus,
      run: boxIntoPickupTote,
    },
  ],
}

/** Once every order is labelled: carry the pickup tote to the door for FedEx. */
function* handToFedex(_params: UnitParams, ctx: SimContext): SimTask {
  const { world } = ctx
  const { pickupTote } = getIntegrated(ctx)
  const boxCount = getOccupants(pickupTote).length
  ctx.statusText = `Picking up the FedEx tote: ${boxCount} labelled ${boxCount === 1 ? "box" : "boxes"}`
  yield* pickUpInFront(
    {
      item: pickupTote.group,
      leftGrip: pickupTote.leftHandle,
      rightGrip: pickupTote.rightHandle,
    },
    ctx,
  )
  ctx.statusText = "Carrying the boxes to the door for the FedEx pickup"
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
      item: pickupTote.group,
      toParent: world.root,
      toPosition: new Vector3(OUTBOUND_SPOT.xM, 0, OUTBOUND_SPOT.zM),
    },
    ctx,
  )
  for (const unit of world.units)
    if (unit.stage === "in_carton") unit.stage = "shipped"
  world.isCartonShipped = true
  ctx.statusText = `${boxCount} orders out for FedEx pickup`
}

export const HAND_TO_FEDEX_STEP: JobStep = {
  label: "Boxes to the door for FedEx",
  station: STATIONS.shipReady,
  closeUpView: { ...SHIP_CLOSE_UP, distanceM: 1.5 },
  getFocusPoint: (_params, ctx) => {
    const { pickupTote } = getIntegrated(ctx)
    return pickupTote.group.getWorldPosition(new Vector3())
  },
  run: handToFedex,
}

/** Where the integrated line's boxes wait for the pickup, for the bench checks. */
export const PICKUP_TOTE_SPOT = INTEGRATED_BENCH_SPOTS.pickupTote
