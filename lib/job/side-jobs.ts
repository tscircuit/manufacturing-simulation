import {
  collectBooklets,
  collectEnclosures,
  countBookletsToFinish,
  countEnclosuresOnPlates,
} from "lib/job/enclosure-and-booklet-steps"
import { collectPrintedLabels } from "lib/job/label-collection"
import {
  getLaserJobLabel,
  hasLaserWork,
  runLaserJob,
} from "lib/job/laser-steps"
import {
  collectFinishedPlates,
  getFinishedPrinters,
  refillSpacerBasket,
} from "lib/job/printer-steps"
import {
  collectTpuInserts,
  getInsertsOnPrinters,
} from "lib/job/tpu-insert-steps"
import type { TableId } from "lib/layout/station-layout"
import type { SideJob, SimContext } from "lib/simulation/sim-context"
import type { SimTask } from "lib/tasks/coroutines"

/** Empty the finished plates into a tub and pour it into the assembly basket, start to finish. */
export function* collectPlatesAndRefill(ctx: SimContext): SimTask {
  yield* collectFinishedPlates(ctx)
  yield* refillSpacerBasket(ctx)
}

/** Printer or label work at an equipment bench that can be fitted in between units of a bench run. */
export function getSideJobAt(
  params: { tableId: TableId | null },
  ctx: SimContext,
): SideJob | null {
  const { world } = ctx
  if (params.tableId === "tpu_bench") return getTpuJob(ctx)
  if (params.tableId === "printer_bench" && world.integrated)
    return getEnclosureJob(ctx)
  if (params.tableId === "printer_bench") {
    const finishedCount = getFinishedPrinters(ctx).length
    if (finishedCount === 0) return null
    return {
      label: `collect ${finishedCount === 1 ? "the finished plate" : `${finishedCount} finished plates`} and refill the spacers`,
      createTask: () => collectPlatesAndRefill(ctx),
    }
  }
  if (params.tableId === "laser_bench") {
    if (!hasLaserWork(ctx)) return null
    return {
      label: getLaserJobLabel(ctx),
      createTask: () => runLaserJob({}, ctx),
    }
  }
  if (params.tableId === "label_bench")
    return getLabelJob(ctx) ?? getBookletJob(ctx)
  return null
}

export function getLabelJob(ctx: SimContext): SideJob | null {
  const sheetCount = ctx.world.labelPrinter.printedSheets.length
  if (sheetCount === 0) return null
  return {
    label: `take ${sheetCount} printed label ${sheetCount === 1 ? "sheet" : "sheets"} to pack-out`,
    createTask: () => collectPrintedLabels(ctx),
  }
}

/** Integrated line: the P1S's finished TPU insert to pack-out. */
export function getTpuJob(ctx: SimContext): SideJob | null {
  const count = getInsertsOnPrinters(ctx).length
  if (count === 0) return null
  return {
    label: `take ${count === 1 ? "the printed TPU insert" : `${count} printed TPU inserts`} to pack-out`,
    createTask: () => collectTpuInserts(ctx),
  }
}

/** Integrated line: the P2S and H2S enclosure sets to the assembly bench. */
export function getEnclosureJob(ctx: SimContext): SideJob | null {
  const count = countEnclosuresOnPlates(ctx)
  if (count === 0) return null
  return {
    label: `take ${count} printed enclosure ${count === 1 ? "set" : "sets"} to assembly`,
    createTask: () => collectEnclosures(ctx),
  }
}

/** Integrated line: finish the printed booklets and take them to pack-out. */
export function getBookletJob(ctx: SimContext): SideJob | null {
  const count = countBookletsToFinish(ctx)
  if (count === 0) return null
  return {
    label: `fold and staple ${count} printed ${count === 1 ? "booklet" : "booklets"}, take them to pack-out`,
    createTask: () => collectBooklets(ctx),
  }
}

/** Run a side job asked for during a bench run, now that the operator is between units with empty hands. */
export function* runPendingSideJob(ctx: SimContext): SimTask {
  const sideJob = ctx.progress.pendingSideJob
  if (!sideJob) return
  ctx.progress.pendingSideJob = null
  const statusText = ctx.statusText
  ctx.statusText = `Between units: going to ${sideJob.label}`
  yield* sideJob.createTask()
  ctx.statusText = statusText
}
