import {
  getFollowUp,
  getNextUnitWork,
  runBench,
  runFullBatch,
} from "lib/job/bench-work"
import {
  collectBooklets,
  collectEnclosures,
  countBookletsToFinish,
  countEnclosuresOnPlates,
} from "lib/job/enclosure-and-booklet-steps"
import { collectPrintedLabels } from "lib/job/label-collection"
import {
  ensureBoxesAtPackOut,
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
  ensureInsertsAtPackOut,
  getInsertsOnPrinters,
} from "lib/job/tpu-insert-steps"
import type { TableId } from "lib/layout/station-layout"
import type { LineStartId } from "lib/simulation/line-setup"
import type { SimContext } from "lib/simulation/sim-context"
import type { SimTask } from "lib/tasks/coroutines"

/** One bench's work, start to finish, for the batch. */
export type BenchScenarioId =
  | "bench_assembly"
  | "bench_qc"
  | "bench_pack_out"
  | "bench_ship_ready"

export const BENCH_SCENARIOS: Record<
  BenchScenarioId,
  { tableId: TableId; startId: LineStartId }
> = {
  bench_assembly: { tableId: "assembly_bench", startId: "assembly" },
  bench_qc: { tableId: "qc_bench", startId: "qc" },
  bench_pack_out: { tableId: "pack_out_bench", startId: "pack_out" },
  bench_ship_ready: { tableId: "ship_ready_bench", startId: "ship_ready" },
}

export function isBenchScenario(
  scenarioId: ScenarioId,
): scenarioId is BenchScenarioId {
  return scenarioId in BENCH_SCENARIOS
}

export type ScenarioId =
  | BenchScenarioId
  | "run_batch"
  | "refill_spacers"
  | "collect_labels"
  | "engrave_boxes"
  | "collect_tpu"
  | "collect_enclosures"
  | "collect_booklets"

/**
 * Run the line from wherever it is now, bench by bench, until everything
 * ships. Work set aside earlier (`before`) is finished first.
 */
export function* runBatchScenario(
  params: { before?: SimTask[] },
  ctx: SimContext,
): SimTask {
  for (const task of params.before ?? []) yield* task
  yield* runFullBatch(ctx)
}

/** What the operator is doing for each button, for status and the set-aside list. */
export const SCENARIO_LABELS: Record<ScenarioId, string> = {
  run_batch: "Running the line",
  bench_assembly: "Working the assembly bench",
  bench_qc: "Working the QC bench",
  bench_pack_out: "Working the pack-out bench",
  bench_ship_ready: "Working the ship-ready bench",
  refill_spacers: "Collecting prints for the spacer basket",
  collect_tpu: "Fetching TPU inserts from the P1S",
  collect_enclosures: "Fetching enclosures from the P2S and H2S",
  collect_booklets: "Folding the printed manuals",
  collect_labels: "Taking printed labels to pack-out",
  engrave_boxes: "Engraving boxes",
}

/** Why a job button has nothing to do right now, or null when it can run. */
export function getScenarioBlocker(
  params: { scenarioId: ScenarioId },
  ctx: SimContext,
): string | null {
  const { world } = ctx
  if (isBenchScenario(params.scenarioId)) return null
  switch (params.scenarioId) {
    case "run_batch":
      return null
    case "refill_spacers":
      if (world.integrated)
        return getScenarioBlocker({ scenarioId: "collect_tpu" }, ctx)
      return getFinishedPrinters(ctx).length === 0 && !world.carriedTub
        ? "No printer has a finished plate yet. Use “3D prints ready” to finish them."
        : null
    case "collect_tpu":
      return getInsertsOnPrinters(ctx).length === 0
        ? "No TPU insert is waiting on the P1S. Use “3D prints ready” to finish one."
        : null
    case "collect_enclosures":
      return countEnclosuresOnPlates(ctx) === 0
        ? "No enclosure is waiting on the P2S or H2S. Use “3D prints ready” to finish them."
        : null
    case "collect_booklets":
      return countBookletsToFinish(ctx) === 0
        ? "No printed manuals are waiting at the booklet printer."
        : null
    case "collect_labels":
      return world.labelPrinter.printedSheets.length === 0
        ? "The label printer hasn't printed any sheets yet. Use “Labels printed” to fill its tray."
        : null
    case "engrave_boxes":
      if (!world.uvLaser) return "This line has no UV laser"
      if (hasLaserWork(ctx)) return null
      return world.uvLaser.isEngraving
        ? "The UV laser is still engraving. Use “Engraving done” to finish it."
        : "Every box is engraved and at pack-out"
  }
}

/** The task behind a job button (everything but "Run the line"). */
export function createScenarioTask(
  params: { scenarioId: ScenarioId },
  ctx: SimContext,
): SimTask {
  if (isBenchScenario(params.scenarioId))
    return runBenchScenario(
      { tableId: BENCH_SCENARIOS[params.scenarioId].tableId },
      ctx,
    )
  switch (params.scenarioId) {
    case "run_batch":
      return runBatchScenario({}, ctx)
    case "refill_spacers":
      return refillSpacersScenario(ctx)
    case "collect_tpu":
      return collectTpuInserts(ctx)
    case "collect_enclosures":
      return collectEnclosures(ctx)
    case "collect_booklets":
      return collectBooklets(ctx)
    case "collect_labels":
      return collectLabelsScenario(ctx)
    case "engrave_boxes":
      return engraveBoxesScenario(ctx)
  }
}

/** Collect every finished printer plate and pour the spacers into the assembly basket. */
export function* refillSpacersScenario(ctx: SimContext): SimTask {
  if (ctx.world.integrated) {
    if (getInsertsOnPrinters(ctx).length === 0) {
      ctx.statusText =
        "No TPU insert is waiting on the printers. Use “3D prints are ready” to finish one."
      return
    }
    yield* collectTpuInserts(ctx)
    return
  }
  if (getFinishedPrinters(ctx).length === 0 && !ctx.world.carriedTub) {
    ctx.statusText =
      "No printer has a finished plate yet. Use “3D prints ready” to finish them."
    return
  }
  yield* collectFinishedPlates(ctx)
  yield* refillSpacerBasket(ctx)
}

/** Take the printed label sheets from the label printer to pack-out. */
export function* collectLabelsScenario(ctx: SimContext): SimTask {
  if (ctx.world.labelPrinter.printedSheets.length === 0) {
    ctx.statusText =
      "The label printer hasn't printed any sheets yet. Use “Labels printed” to fill its tray."
    return
  }
  yield* collectPrintedLabels(ctx)
}

/** At the UV laser: unload a finished run, start the next, and take the engraved boxes to pack-out. */
export function* engraveBoxesScenario(ctx: SimContext): SimTask {
  if (!ctx.world.uvLaser) {
    ctx.statusText = "This line has no UV laser"
    return
  }
  if (!hasLaserWork(ctx)) {
    ctx.statusText = ctx.world.uvLaser.isEngraving
      ? "The UV laser is still engraving. Use “Engraving done” to finish it."
      : "Every box is engraved and at pack-out"
    return
  }
  yield* runLaserJob({}, ctx)
}

/** One bench: fetch what it needs from the printers, then work through everything waiting there and move it on. */
export function* runBenchScenario(
  params: { tableId: TableId },
  ctx: SimContext,
): SimTask {
  const { tableId } = params
  if (ctx.world.integrated) {
    if (tableId === "assembly_bench" && countEnclosuresOnPlates(ctx) > 0)
      yield* collectEnclosures(ctx)
    if (tableId === "pack_out_bench") {
      yield* ensureInsertsAtPackOut(ctx)
      if (countBookletsToFinish(ctx) > 0) yield* collectBooklets(ctx)
    }
  }
  if (ctx.world.uvLaser && tableId === "pack_out_bench")
    yield* ensureBoxesAtPackOut(ctx)
  yield* runBench({ tableId }, ctx)
}

/** Does this bench have anything waiting, or a move to make on its own? */
export function hasBenchWork(
  params: { scenarioId: BenchScenarioId },
  ctx: SimContext,
): boolean {
  const { tableId } = BENCH_SCENARIOS[params.scenarioId]
  if (!ctx.tableLayout[tableId]) return false
  return (
    getNextUnitWork({ tableId }, ctx) !== null ||
    getFollowUp({ tableId }, ctx) !== null
  )
}
