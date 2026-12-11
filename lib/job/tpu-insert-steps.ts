import { describeOrder, SHIFT_ORDERS } from "lib/job/shopify-orders"
import { STATIONS } from "lib/layout/station-layout"
import type { BambuPrinter } from "lib/models/bambu-printer"
import { TPU_INSERT } from "lib/models/tpu-insert"
import type { SimContext } from "lib/simulation/sim-context"
import { pickUpInFront, setDownFromCarry } from "lib/tasks/carry-motions"
import { type SimTask, tween } from "lib/tasks/coroutines"
import {
  grabObject,
  moveObject,
  releaseHand,
  walkToStation,
} from "lib/tasks/operator-motions"
import {
  IDENTITY_QUATERNION,
  INTEGRATED_BENCH_SPOTS,
  PRINTER_BENCH_SPOTS,
} from "lib/world/bench-spots"
import {
  getInsertStackPosition,
  stackInsertAtPackOut,
  type TpuInsertState,
} from "lib/world/integrated-benches"
import { Group, Object3D, Vector3 } from "three"

const DOOR_OPEN_CCW_YAW_RADIANS = -1.75

/** Inserts printed and still on a printer's plate. */
export function getInsertsOnPrinters(ctx: SimContext): TpuInsertState[] {
  return (ctx.world.integrated?.tpuInserts ?? []).filter(
    (state) => state.printer !== null && state.isPrinted,
  )
}

/** A printer's sign on the integrated line: the TPU insert or enclosures it holds. */
export function getTpuPrinterStatusText(
  printer: BambuPrinter,
  ctx: SimContext,
): string | null {
  const integrated = ctx.world.integrated
  if (!integrated) return null
  if (printer !== integrated.tpuPrinter) {
    const sets = integrated.enclosuresOnPlates.filter(
      (item) => item.printer === printer,
    ).length
    return sets > 0
      ? `${printer.model}: ${sets} enclosure ${sets === 1 ? "set" : "sets"} ready`
      : `${printer.model}: enclosures, idle`
  }
  const state = integrated.tpuInserts.find((item) => item.printer === printer)
  if (!state) return `${printer.model}: TPU, idle`
  const order = SHIFT_ORDERS[state.orderIndex]
  return state.isPrinted
    ? `${printer.model}: TPU insert for ${order.orderNumber} ready`
    : `${printer.model}: printing the TPU insert for ${order.orderNumber}`
}

export function* swingDoor(params: {
  printer: BambuPrinter
  isOpening: boolean
}): SimTask {
  const { door } = params.printer
  yield* tween({
    durationSeconds: 0.9,
    onProgress: (progress) => {
      door.rotation.y =
        DOOR_OPEN_CCW_YAW_RADIANS * (params.isOpening ? progress : 1 - progress)
    },
  })
}

/**
 * Take every finished TPU insert pair off the printers, stack them on the
 * printer bench, carry them to pack-out and set each pair in its order's place.
 */
export function* collectTpuInserts(ctx: SimContext): SimTask {
  const finished = getInsertsOnPrinters(ctx)
  if (finished.length === 0) return
  const { world, operator } = ctx
  ctx.progress.isOperatorBusy = true
  const tpuBench = world.tables.tpu_bench
  const bundle = new Group()
  bundle.position.copy(INTEGRATED_BENCH_SPOTS.tpuCarryStack)
  tpuBench.add(bundle)
  let stackHeightM = 0
  for (const state of finished) {
    const printer = state.printer
    if (!printer) continue
    const order = SHIFT_ORDERS[state.orderIndex]
    yield* walkToStation(STATIONS.p1s, ctx)
    ctx.statusText = `Opening the ${printer.model}: the TPU insert for ${describeOrder(order)}`
    yield* swingDoor({ printer, isOpening: true })
    for (const half of [state.insert.lower, state.insert.upper]) {
      ctx.statusText = `Peeling the ${half === state.insert.lower ? "lower" : "upper"} TPU half off the ${printer.model} plate`
      yield* grabObject({
        hand: operator.rightHand,
        object: half,
        localGripPoint: new Vector3(0, TPU_INSERT.halfHeightM, 0.04),
        fingerCurl: 0.8,
        durationSeconds: 0.6,
      })
      yield* moveObject(
        {
          object: half,
          hand: operator.rightHand,
          parent: bundle,
          localPosition: new Vector3(0, stackHeightM, 0),
          localQuaternion: IDENTITY_QUATERNION,
          durationSeconds: 1,
          arcHeightM: 0.08,
        },
        ctx,
      )
      yield* releaseHand(operator.rightHand)
      stackHeightM += TPU_INSERT.halfHeightM
    }
    state.printer = null
    yield* swingDoor({ printer, isOpening: false })
  }
  const leftGrip = new Object3D()
  leftGrip.position.set(-TPU_INSERT.lengthM / 2, stackHeightM / 2, 0)
  const rightGrip = new Object3D()
  rightGrip.position.set(TPU_INSERT.lengthM / 2, stackHeightM / 2, 0)
  bundle.add(leftGrip, rightGrip)
  ctx.statusText = `Picking up ${finished.length} TPU insert ${finished.length === 1 ? "pair" : "pairs"}`
  ctx.cameraHint = null
  yield* pickUpInFront({ item: bundle, leftGrip, rightGrip }, ctx)
  ctx.statusText = `Carrying the TPU inserts to the pack-out bench`
  yield* walkToStation(STATIONS.packOut, ctx)
  const packBench = world.tables.pack_out_bench
  const firstPlace = getInsertStackPosition(finished[0].orderIndex)
  yield* setDownFromCarry(
    {
      item: bundle,
      toParent: packBench,
      toPosition: firstPlace.setY(PRINTER_BENCH_SPOTS.p2s.y),
    },
    ctx,
  )
  for (const state of finished)
    stackInsertAtPackOut({ state, bench: packBench })
  bundle.removeFromParent()
  ctx.progress.isOperatorBusy = false
  ctx.statusText = `${finished.length} TPU insert ${finished.length === 1 ? "pair" : "pairs"} added at pack-out`
}

/** The batch run needs every order's insert at pack-out before packing. */
export function* ensureInsertsAtPackOut(ctx: SimContext): SimTask {
  if (getInsertsOnPrinters(ctx).length > 0) yield* collectTpuInserts(ctx)
}
