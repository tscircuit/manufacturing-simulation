import type { ProductLine } from "lib/job/job-plan"
import { SHIFT_MOTOR_COUNT, SHIFT_ORDERS } from "lib/job/shopify-orders"
import {
  BARE_UNIT_TABLE_LAYOUT,
  BATCH_SIZE,
  INTEGRATED_TABLE_LAYOUT,
  KIT_TABLE_LAYOUT,
  WORK_TABLE,
} from "lib/layout/station-layout"
import type { JobButton } from "lib/simulation/job-buttons"
import { LINE_STARTS, type LineStartId } from "lib/simulation/line-setup"
import type { ScenarioId } from "lib/simulation/scenarios"
import type { SimulationMode } from "lib/simulation/sim-context"
import type { ReactNode, Ref } from "react"

const BARE_UNIT_START_LABELS: Record<LineStartId, string> = {
  assembly: "QC: boards in the untested tray",
  qc: "QC: boards in the untested tray",
  pack_out: "Bagging: passed boards in the tray",
  ship_ready: "Ship-ready: bagged, in the tote",
}

const INTEGRATED_START_LABELS: Record<LineStartId, string> = {
  assembly: "Assembly: motors and enclosures",
  qc: "QC: assembled, in the rack",
  pack_out: "Pack-out: tested, inserts ready",
  ship_ready: "Ship-ready: orders boxed, in the tote",
}
const MODE_HELP: Record<SimulationMode, string> = {
  simulation:
    "Watch: the operator works on their own. Send them to a job below and watch it play out.",
  game: "Play: you are the operator. Walk with WASD or the arrows, E works the bench you stand at, R carries what's ready to the next bench, C goes back to work you left.",
}

const SPEED_OPTIONS = [0.5, 1, 2, 4, 8, 16]
const LINE_START_IDS: LineStartId[] = [
  "assembly",
  "qc",
  "pack_out",
  "ship_ready",
]

export function ControlPanel(props: {
  detailsRef: Ref<HTMLDetailsElement>
  mode: SimulationMode
  productLine: ProductLine
  jobButtons: JobButton[]
  /** Work paused or set aside, newest last. */
  heldWork: string[]
  isWorking: boolean
  onCarryOn: () => void
  jobUnitCount: number
  onJobUnitCountChange: (unitCount: number) => void
  isPaused: boolean
  speed: number
  onModeChange: (mode: SimulationMode) => void
  onScenarioStart: (scenarioId: ScenarioId) => void
  onPauseToggle: () => void
  onSpeedChange: (speed: number) => void
  onReset: () => void
  onStartAt: (startId: LineStartId) => void
  onPrintsReady: () => void
  onLabelsPrinted: () => void
  onEngravingDone: () => void
  onToggle?: () => void
  /** Extra controls shown at the end, e.g. the camera bar on phones. */
  children?: ReactNode
}) {
  const tableHeightInches = Math.round(WORK_TABLE.topHeightM / 0.0254)
  return (
    <section className="panel ctl">
      <details open ref={props.detailsRef} onToggle={props.onToggle}>
        <summary>
          <span>
            <span className="eyebrow">2325 · Unit 322</span>
            <br />
            {props.productLine === "bagged"
              ? "Bare unit, bagged"
              : props.productLine === "integrated"
                ? "Integrated motor, Shopify orders"
                : "Line simulation"}
          </span>
        </summary>
        <div className="body">
          <div className="grp">
            <span className="eyebrow">Mode</span>
            <div className="seg">
              <button
                type="button"
                aria-pressed={props.mode === "simulation"}
                onClick={() => props.onModeChange("simulation")}
              >
                Watch
              </button>
              <button
                type="button"
                aria-pressed={props.mode === "game"}
                onClick={() => props.onModeChange("game")}
              >
                Play
              </button>
            </div>
          </div>
          <p className="muted help">{MODE_HELP[props.mode]}</p>
          {props.productLine === "integrated" ? (
            <div className="grp stack">
              <span className="eyebrow">Shopify queue</span>
              <span>
                {SHIFT_ORDERS.length} orders, {SHIFT_MOTOR_COUNT} motors
              </span>
              <span className="muted">
                {SHIFT_ORDERS.map(
                  (order) => `${order.orderNumber} ×${order.motorCount}`,
                ).join(" · ")}
              </span>
            </div>
          ) : (
            <div className="grp">
              <span className="eyebrow">Simulate</span>
              <div className="seg">
                <button
                  type="button"
                  aria-pressed={props.jobUnitCount === BATCH_SIZE}
                  onClick={() => props.onJobUnitCountChange(BATCH_SIZE)}
                >
                  Full batch ({BATCH_SIZE})
                </button>
                <button
                  type="button"
                  aria-pressed={props.jobUnitCount === 1}
                  onClick={() => props.onJobUnitCountChange(1)}
                >
                  One at a time
                </button>
              </div>
            </div>
          )}
          <div className="grp stack">
            <span className="eyebrow">Send the operator to</span>
            {props.jobButtons.map((job) => (
              <button
                key={job.scenarioId}
                type="button"
                disabled={job.blockedReason !== null}
                title={job.blockedReason ?? undefined}
                onClick={() => props.onScenarioStart(job.scenarioId)}
              >
                {job.label}
              </button>
            ))}
            <span className="muted help">
              {props.mode === "game"
                ? "Sends the operator to do it for you and switches to Watch."
                : "Runs now. What they were doing waits at its bench, and they go back to it after."}
            </span>
          </div>
          {props.heldWork.length > 0 && (
            <div className="grp stack">
              <span className="eyebrow">Waiting where you left it</span>
              {props.heldWork.map((label, index) => (
                // Labels can repeat; the position in the list is the identity.
                // biome-ignore lint/suspicious/noArrayIndexKey: ordered list
                <span key={index}>{label}</span>
              ))}
              <button
                type="button"
                disabled={props.isWorking}
                onClick={props.onCarryOn}
              >
                Carry on with the{" "}
                {props.heldWork.length > 1 ? "latest" : "work"}
              </button>
            </div>
          )}
          <div className="grp stack">
            <span className="eyebrow">
              Jump to a bench with {props.jobUnitCount} ready
            </span>
            <select
              aria-label="Start the batch at a bench"
              value=""
              onChange={(event) => {
                const startId = LINE_START_IDS.find(
                  (id) => id === event.target.value,
                )
                if (startId) props.onStartAt(startId)
              }}
            >
              <option value="" disabled>
                Choose a bench…
              </option>
              {LINE_START_IDS.filter(
                // The bare-unit line has no assembly bench.
                (startId) =>
                  props.productLine !== "bagged" || startId !== "assembly",
              ).map((startId) => (
                <option key={startId} value={startId}>
                  {props.productLine === "bagged"
                    ? BARE_UNIT_START_LABELS[startId]
                    : props.productLine === "integrated"
                      ? INTEGRATED_START_LABELS[startId]
                      : LINE_STARTS[startId].label}
                </option>
              ))}
            </select>
          </div>
          <div className="grp stack">
            <span className="eyebrow">Equipment</span>
            <div className="row">
              <button type="button" onClick={props.onPrintsReady}>
                3D prints are ready
              </button>
              <button type="button" onClick={props.onLabelsPrinted}>
                Labels printed
              </button>
              {props.productLine === "kit" && (
                <button type="button" onClick={props.onEngravingDone}>
                  Engraving done
                </button>
              )}
            </div>
          </div>
          <div className="grp">
            <span className="eyebrow">Clock</span>
            <div className="row">
              <button
                type="button"
                aria-pressed={props.isPaused}
                onClick={props.onPauseToggle}
              >
                {props.isPaused ? "Resume" : "Pause"}
              </button>
              <select
                aria-label="Simulation speed"
                value={props.speed}
                onChange={(event) =>
                  props.onSpeedChange(Number(event.target.value))
                }
              >
                {SPEED_OPTIONS.map((speed) => (
                  <option key={speed} value={speed}>
                    {speed}×
                  </option>
                ))}
              </select>
              <button type="button" onClick={props.onReset}>
                Reset
              </button>
            </div>
          </div>
          {props.children && <div className="grp">{props.children}</div>}
          <dl className="facts">
            <dt>Operator</dt>
            <dd>6′2″ · 1.88 m</dd>
            <dt>Floor</dt>
            <dd>18′3½″ × 47′5¼″</dd>
            <dt>Tables</dt>
            <dd>
              {
                Object.values(
                  props.productLine === "bagged"
                    ? BARE_UNIT_TABLE_LAYOUT
                    : props.productLine === "integrated"
                      ? INTEGRATED_TABLE_LAYOUT
                      : KIT_TABLE_LAYOUT,
                ).filter(Boolean).length
              }{" "}
              × 6′ standing desks, {tableHeightInches}″ high
            </dd>
          </dl>
        </div>
      </details>
    </section>
  )
}
