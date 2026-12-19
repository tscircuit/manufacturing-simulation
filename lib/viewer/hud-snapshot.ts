import type { ProductLine } from "lib/job/job-plan"
import type { ScenarioRow } from "lib/simulation/scenario-list"
import type { SimulationMode } from "lib/simulation/sim-context"
import type { CameraMode } from "lib/viewer/camera-rig"
import type { UnitStage } from "lib/world/create-world"

export type StepRowState = "pending" | "active" | "done"

/** Everything the HUD panels render, rebuilt a few times a second. */
export interface HudSnapshot {
  robotLoading?: boolean
  desktopRobot?: boolean
  robotOrderIndex?: number
  mode: SimulationMode
  /** The full kit line or the bare-unit bag line. */
  productLine: ProductLine
  /** Units in this job: a full batch or 1 motor. */
  jobUnitCount: number
  statusText: string
  isPaused: boolean
  speed: number
  cameraMode: CameraMode
  isAutoCloseUp: boolean
  isSoundOn: boolean
  steps: Array<{
    label: string
    seconds: number
    completedCount: number
    /** Null for moves that happen as often as the line needs. */
    runCount: number | null
    state: StepRowState
  }>
  walkingSeconds: number
  cycleSeconds: number
  /** E: run this bench, collect prints or refill; Pause / Resume while something runs. */
  benchPromptLabel: string | null
  /** R: move what's ready on to the next bench. */
  carryPromptLabel: string | null
  /** C: go back to the paused work. */
  resumePromptLabel: string | null
  screwdriverPromptLabel: string | null
  unitsByStage: Array<{ stage: UnitStage; count: number }>
  labelsAtPackOut: number
  /** Printed label sheets waiting in the Epson's tray. */
  printedLabelSheets: number
  spacersInBasket: number
  /** One status line per 3D printer. */
  printerLines: string[]
  /** Every scenario on this line, with what's waiting and whether it's running. */
  scenarios: ScenarioRow[]
  /** Work paused or set aside, newest last, e.g. "Assembly bench: driving long screw 2". */
  heldWork: string[]
  /** The operator is busy with something (not paused). */
  isWorking: boolean
}
