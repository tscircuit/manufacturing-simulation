import { countWaitingUnits, getFollowUp } from "lib/job/bench-work"
import {
  countBookletsToFinish,
  countEnclosuresOnPlates,
} from "lib/job/enclosure-and-booklet-steps"
import { getFinishedPrinters } from "lib/job/printer-steps"
import { SHIFT_ORDERS } from "lib/job/shopify-orders"
import { getInsertsOnPrinters } from "lib/job/tpu-insert-steps"
import {
  BENCH_SCENARIOS,
  type BenchScenarioId,
  getScenarioBlocker,
  hasBenchWork,
  isBenchScenario,
  type ScenarioId,
} from "lib/simulation/scenarios"
import type { SimContext } from "lib/simulation/sim-context"

/** Running now; stopped part-way (Run carries on); ready to run; or nothing to do yet. */
export type ScenarioState = "running" | "stopped" | "ready" | "blocked"

/** One row of the scenario list: what it is, what's waiting, and whether it runs. */
export interface ScenarioRow {
  scenarioId: ScenarioId
  label: string
  /** What's waiting, or why there's nothing to do. */
  detail: string
  state: ScenarioState
}

function plural(params: { count: number; word: string }): string {
  return `${params.count} ${params.word}${params.count === 1 ? "" : "s"}`
}

/** Every scenario on this line, in line order: the whole line, each bench, then each fetch job. */
function getScenarioIds(ctx: SimContext): ScenarioId[] {
  const { world } = ctx
  const benches = (Object.keys(BENCH_SCENARIOS) as BenchScenarioId[]).filter(
    (scenarioId) => ctx.tableLayout[BENCH_SCENARIOS[scenarioId].tableId],
  )
  // The BLDC line has no printer, label or laser bench to fetch from.
  if (world.bldc) return ["run_batch", ...benches]
  const jobs: ScenarioId[] = world.integrated
    ? [
        "collect_enclosures",
        "collect_tpu",
        "collect_booklets",
        "collect_labels",
      ]
    : world.uvLaser
      ? ["refill_spacers", "engrave_boxes", "collect_labels"]
      : ["refill_spacers", "collect_labels"]
  return ["run_batch", ...benches, ...jobs]
}

function getBenchDetail(
  params: { scenarioId: BenchScenarioId },
  ctx: SimContext,
): string {
  const { tableId } = BENCH_SCENARIOS[params.scenarioId]
  if (!hasBenchWork(params, ctx))
    return `Nothing waiting yet: Run starts the line over with ${ctx.progress.unitCount} ready here`
  const waiting = countWaitingUnits({ tableId }, ctx)
  if (waiting > 0)
    return `${plural({ count: waiting, word: ctx.world.integrated ? "motor" : ctx.world.bldc ? "controller" : "unit" })} waiting`
  return getFollowUp({ tableId }, ctx)?.row.step.label ?? "Work waiting"
}

function getLabel(params: { scenarioId: ScenarioId }, ctx: SimContext): string {
  const { scenarioId } = params
  const { world, progress } = ctx
  if (isBenchScenario(scenarioId)) {
    const { tableId } = BENCH_SCENARIOS[scenarioId]
    const bench = ctx.tableLayout[tableId]?.label ?? tableId
    return tableId === "ship_ready_bench" && world.integrated
      ? `${bench}: FedEx labels, out the door`
      : tableId === "ship_ready_bench" && world.bldc
        ? `${bench}: outbound tote, out the door`
        : tableId === "ship_ready_bench"
          ? `${bench}: seal and ship`
          : bench
  }
  switch (scenarioId) {
    case "run_batch":
      return world.integrated
        ? `Whole line: ${SHIFT_ORDERS.length} orders to FedEx`
        : world.bldc
          ? `Whole line: ${progress.unitCount === 1 ? "one controller" : `${progress.unitCount} controllers`} to the door`
          : `Whole line: ${progress.unitCount === 1 ? "one motor" : `${progress.unitCount} motors`} to ship`
    case "collect_enclosures":
      return "Fetch enclosures (P2S + H2S)"
    case "collect_tpu":
      return "Fetch TPU inserts (P1S)"
    case "collect_booklets":
      return "Fold the printed manuals"
    case "collect_labels":
      return "Take printed labels to pack-out"
    case "refill_spacers":
      return "Collect prints, refill spacers"
    case "engrave_boxes":
      return "Engrave boxes (UV laser)"
    default:
      return scenarioId
  }
}

function getReadyDetail(
  params: { scenarioId: ScenarioId },
  ctx: SimContext,
): string {
  switch (params.scenarioId) {
    case "run_batch":
      return ctx.progress.isJobComplete
        ? "Everything shipped: starts over"
        : "Every bench in turn, from where the line is"
    case "collect_enclosures":
      return `${plural({ count: countEnclosuresOnPlates(ctx), word: "set" })} on the plates`
    case "collect_tpu":
      return `${plural({ count: getInsertsOnPrinters(ctx).length, word: "insert" })} on the P1S`
    case "collect_booklets":
      return `${plural({ count: countBookletsToFinish(ctx), word: "manual" })} printed`
    case "collect_labels":
      return `${plural({ count: ctx.world.labelPrinter.printedSheets.length, word: "sheet" })} in the tray`
    case "refill_spacers":
      return `${plural({ count: getFinishedPrinters(ctx).length, word: "finished plate" })}`
    default:
      return "Ready"
  }
}

/** The scenario list for the panel, with what's waiting at each. */
export function getScenarioRows(
  params: {
    runningScenarioId: ScenarioId | null
    stoppedScenarioIds: ScenarioId[]
  },
  ctx: SimContext,
): ScenarioRow[] {
  return getScenarioIds(ctx).map((scenarioId) => {
    const label = getLabel({ scenarioId }, ctx)
    if (params.runningScenarioId === scenarioId)
      return { scenarioId, label, detail: ctx.statusText, state: "running" }
    if (params.stoppedScenarioIds.includes(scenarioId))
      return {
        scenarioId,
        label,
        detail: "Stopped part-way: Run carries on",
        state: "stopped",
      }
    if (isBenchScenario(scenarioId))
      return {
        scenarioId,
        label,
        detail: getBenchDetail({ scenarioId }, ctx),
        state: "ready",
      }
    const blocker = getScenarioBlocker({ scenarioId }, ctx)
    return blocker
      ? { scenarioId, label, detail: blocker, state: "blocked" }
      : {
          scenarioId,
          label,
          detail: getReadyDetail({ scenarioId }, ctx),
          state: "ready",
        }
  })
}
