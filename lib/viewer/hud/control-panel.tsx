import type { ProductLine } from "lib/job/job-plan"
import { SHIFT_MOTOR_COUNT, SHIFT_ORDERS } from "lib/job/shopify-orders"
import {
  BARE_UNIT_TABLE_LAYOUT,
  BATCH_SIZE,
  INTEGRATED_TABLE_LAYOUT,
  KIT_TABLE_LAYOUT,
  WORK_TABLE,
} from "lib/layout/station-layout"
import type { ScenarioRow } from "lib/simulation/scenario-list"
import type { ScenarioId } from "lib/simulation/scenarios"
import type { SimulationMode } from "lib/simulation/sim-context"
import type { ReactNode, Ref } from "react"

const MODE_HELP: Record<SimulationMode, string> = {
  simulation:
    "Sim: pick a scenario and press Run; the operator does it on their own. Stop leaves it exactly where it is, and Run again carries on. Switching scenarios keeps the others as they are.",
  game: "Play: you are the operator. Walk with WASD or the arrows, E works the bench you stand at, R carries what's ready to the next bench, C goes back to work you left.",
}

const SPEED_OPTIONS = [0.5, 1, 2, 4, 8, 16]

export function ControlPanel(props: {
  robotLoading?: boolean
  desktopRobot?: boolean
  onRobotInspectChange?: (value: boolean) => void
  robotOrderIndex?: number
  onRobotOrderChange?: (index: number) => void
  detailsRef: Ref<HTMLDetailsElement>
  mode: SimulationMode
  productLine: ProductLine
  scenarios: ScenarioRow[]
  onScenarioStop: () => void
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
            {props.desktopRobot
              ? "Desktop NEMA17 packing cell"
              : props.robotLoading
                ? "Integrated motor + mobile robot"
                : props.productLine === "bagged"
                  ? "Bare unit, bagged"
                  : props.productLine === "integrated"
                    ? "Integrated motor, Shopify orders"
                    : "Line simulation"}
          </span>
        </summary>
        <div className="body">
          {props.desktopRobot ? (
            <>
              <p className="muted help">
                Fixed NEMA17 robot at the adjacent packing/shipping table ends.
                It picks an open box, the matching lower TPU, the order’s motors
                and upper TPU, guides the lid shut, and stacks up to three
                mailers on the shipping bench. Stock is staged before the run.
              </p>
              <p className="muted help">
                Three inline{" "}
                <a
                  href="https://www.omc-stepperonline.com/mgl-series-planetary-gearbox-gear-ratio-50-1-backlash-45arc-min-for-5mm-shaft-standard-nema-17-stepper-motor-mgl17-g50"
                  target="_blank"
                  rel="noreferrer"
                >
                  MGL17-G50 50:1 gearboxes
                </a>{" "}
                use drawing-based mounts alongside the actual{" "}
                <a
                  href="https://tscircuit.com/imrishabh18/rp2040-motor-controller#files"
                  target="_blank"
                  rel="noreferrer"
                >
                  RP2040 motor-controller CAD
                </a>{" "}
                and{" "}
                <a
                  href="https://tscircuit.com/MustafaMulla29/usb-pd-cm4-carrier#files"
                  target="_blank"
                  rel="noreferrer"
                >
                  USB-PD CM4 motherboard CAD
                </a>
                . The larger guided screw claw has a replaceable tool flange and
                wrist camera; a fixed camera overlooks the cell.
              </p>
              <label className="check">
                <input
                  type="checkbox"
                  onChange={(e) =>
                    props.onRobotInspectChange?.(e.target.checked)
                  }
                />{" "}
                Inspect CAD (remove service covers)
              </label>
              <p className="muted help">
                Kinematic concept: payload, TPU compression, cardboard closure
                and stacking need physical trials. Five driver channels still
                require power expansion beyond four PD outputs.
              </p>
            </>
          ) : props.robotLoading ? (
            <p className="muted help">
              Pack up to three queued orders. Collect adjacent motors from one
              dock, then handle the box, both TPU halves and lid from one
              packing stop. The wide padded jaws pick open cartons directly from
              the bench. Each packed box rides on the flat onboard tray, then
              goes directly onto the handoff bench. Stock is prepared before the
              run.
            </p>
          ) : (
            <>
              <div className="grp">
                <span className="eyebrow">Mode</span>
                <div className="seg">
                  <button
                    type="button"
                    aria-pressed={props.mode === "simulation"}
                    onClick={() => props.onModeChange("simulation")}
                  >
                    Sim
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
            </>
          )}
          {props.robotOrderIndex !== undefined && (
            <label className="grp stack">
              <span className="eyebrow">
                {props.desktopRobot ? "Order" : "First order in run"}
              </span>
              <select
                aria-label="Robot order"
                value={props.robotOrderIndex}
                onChange={(e) =>
                  props.onRobotOrderChange?.(Number(e.target.value))
                }
              >
                {SHIFT_ORDERS.map((order, index) => (
                  <option key={order.orderNumber} value={index}>
                    {order.orderNumber} · {order.motorCount} {order.color} motor
                    {order.motorCount > 1 ? "s" : ""}
                  </option>
                ))}
              </select>
              <span className="muted">
                {props.desktopRobot
                  ? "Selecting an order stages up to three desktop packing orders."
                  : "Selecting an order stages up to three remaining orders."}
              </span>
            </label>
          )}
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
            <span className="eyebrow">Scenarios</span>
            <ul className="scenarios">
              {props.scenarios.map((scenario) => (
                <li key={scenario.scenarioId} data-state={scenario.state}>
                  <span className="what">
                    <span>{scenario.label}</span>
                    <span className="muted">{scenario.detail}</span>
                  </span>
                  {scenario.state === "running" ? (
                    <button type="button" onClick={props.onScenarioStop}>
                      Stop
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={scenario.state === "blocked"}
                      title={
                        scenario.state === "blocked"
                          ? scenario.detail
                          : undefined
                      }
                      onClick={() => props.onScenarioStart(scenario.scenarioId)}
                    >
                      {scenario.state === "stopped" ? "Carry on" : "Run"}
                    </button>
                  )}
                </li>
              ))}
            </ul>
            {props.mode === "game" && (
              <span className="muted help">
                Running a scenario switches to Sim.
              </span>
            )}
          </div>
          {props.mode === "game" && props.heldWork.length > 0 && (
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
          {!props.robotLoading && (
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
          )}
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
