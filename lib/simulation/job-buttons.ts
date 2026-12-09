import {
  countBookletsToFinish,
  countEnclosuresOnPlates,
} from "lib/job/enclosure-and-booklet-steps"
import { getFinishedPrinters } from "lib/job/printer-steps"
import { SHIFT_ORDERS } from "lib/job/shopify-orders"
import { getInsertsOnPrinters } from "lib/job/tpu-insert-steps"
import { getScenarioBlocker, type ScenarioId } from "lib/simulation/scenarios"
import type { SimContext } from "lib/simulation/sim-context"

/** A button that sends the operator to do one job now. */
export interface JobButton {
  scenarioId: ScenarioId
  label: string
  /** Why there's nothing to do yet; the button is disabled while set. */
  blockedReason: string | null
}

function plural(params: { count: number; word: string }): string {
  return `${params.count} ${params.word}${params.count === 1 ? "" : "s"}`
}

/** The jobs this line's operator can be sent to do, each with what's waiting. */
export function getJobButtons(
  params: { hasHeldWork: boolean },
  ctx: SimContext,
): JobButton[] {
  const { world, progress } = ctx
  const ids: ScenarioId[] = world.integrated
    ? [
        "run_batch",
        "collect_enclosures",
        "collect_tpu",
        "collect_booklets",
        "collect_labels",
      ]
    : world.uvLaser
      ? ["run_batch", "refill_spacers", "collect_labels", "engrave_boxes"]
      : ["run_batch", "refill_spacers", "collect_labels"]
  const sheets = world.labelPrinter.printedSheets.length
  const labels: Record<ScenarioId, string> = {
    run_batch: params.hasHeldWork
      ? "Carry on, then run the line"
      : world.integrated
        ? `Run the line: ${SHIFT_ORDERS.length} orders to FedEx`
        : progress.unitCount === 1
          ? "Run the line: one motor to ship"
          : `Run the line: ${progress.unitCount} motors to ship`,
    refill_spacers: `Collect prints, refill spacers (${plural({ count: getFinishedPrinters(ctx).length, word: "plate" })})`,
    collect_tpu: `Fetch TPU inserts from the P1S (${getInsertsOnPrinters(ctx).length})`,
    collect_enclosures: `Fetch enclosures from the P2S + H2S (${countEnclosuresOnPlates(ctx)})`,
    collect_booklets: `Fold the printed manuals (${countBookletsToFinish(ctx)})`,
    collect_labels: `Take printed labels to pack-out (${plural({ count: sheets, word: "sheet" })})`,
    engrave_boxes: "Engrave boxes, take them to pack-out",
  }
  return ids.map((scenarioId) => ({
    scenarioId,
    label: labels[scenarioId],
    blockedReason: getScenarioBlocker({ scenarioId }, ctx),
  }))
}
