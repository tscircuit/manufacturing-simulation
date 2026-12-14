import { getJobPlan } from "lib/job/bagged-job-plan"
import type { JobPlan, ProductLine } from "lib/job/job-plan"
import { printLabelSheet, printLabelsNow } from "lib/job/label-collection"
import { advanceUvLaser, finishEngravingNow } from "lib/job/laser-steps"
import { advancePrinters, finishPrintsNow } from "lib/job/printer-steps"
import { BLDC_ORDER, BLDC_UNIT_COUNT } from "lib/job/bldc-order"
import { SHIFT_MOTOR_COUNT, SHIFT_ORDERS } from "lib/job/shopify-orders"
import { runPendingSideJob } from "lib/job/side-jobs"
import {
  BARE_UNIT_TABLE_LAYOUT,
  BLDC_TABLE_LAYOUT,
  BATCH_SIZE,
  getLayoutPlacements,
  INTEGRATED_TABLE_LAYOUT,
  KIT_TABLE_LAYOUT,
  OPERATOR_START,
  TABLE_PLACEMENTS,
  type TableId,
} from "lib/layout/station-layout"
import { populatePlate } from "lib/models/bambu-printer"
import { updateFlexCable } from "lib/models/flex-cable"
import { createRoomShell, type RoomShell } from "lib/models/room-shell"
import { createNavGrid } from "lib/navigation/nav-grid"
import {
  createOperator,
  type OperatorHand,
  resetOperator,
} from "lib/operator/create-operator"
import { updateOperatorPose } from "lib/operator/update-operator-pose"
import {
  applyWalkInput,
  type GameActions,
  getBenchAtOperator,
  getGameActions,
  type WalkInput,
} from "lib/simulation/game-actions"
import { type LineStartId, setUpLineAt } from "lib/simulation/line-setup"
import {
  type ParkedObject,
  parkHeldWork,
  unparkWork,
} from "lib/simulation/pause-parking"
import {
  BENCH_SCENARIOS,
  createScenarioTask,
  getScenarioBlocker,
  hasBenchWork,
  isBenchScenario,
  runBatchScenario,
  SCENARIO_LABELS,
  type ScenarioId,
} from "lib/simulation/scenarios"
import type {
  JobProgress,
  SideJob,
  SimContext,
  SimulationMode,
} from "lib/simulation/sim-context"
import type { SimTask } from "lib/tasks/coroutines"
import { walkTo } from "lib/tasks/operator-motions"
import { createWorld } from "lib/world/create-world"
import { Scene, type Vector3 } from "three"

const NAV_GRID_CELL_SIZE_M = 0.1
const NAV_GRID_CLEARANCE_M = 0.27
/** About how long the Epson takes per AveneMark sheet, including feeding. */
const LABEL_SHEET_PRINT_SECONDS = 45
const MOVED_WHILE_PAUSED_M = 0.02

/** E runs the bench (or pauses/resumes); R moves what's ready on; F handles the screwdriver; C resumes paused work. */
export type GameActionKind = "bench" | "carry" | "screwdriver" | "resume"

/** What a hand was doing when the task was paused, so it can pick up exactly there. */
interface PausedHand {
  hand: OperatorHand
  isReaching: boolean
  trackTarget: OperatorHand["trackTarget"]
  targetFingerCurl: number
  targetFingerDirection: Vector3
}

/** Where the operator was, what each hand was doing, and what got set down, when the task was paused. */
interface PausePose {
  x: number
  z: number
  ccwYawRadians: number
  hands: PausedHand[]
  hasWalkedAway: boolean
  parked: ParkedObject[]
  /** The bench the work was paused at, so E there picks it back up. */
  tableId: TableId | null
  /** Job state the paused task expects back after any equipment job done in between. */
  progress: {
    isOperatorBusy: boolean
    activeRowIndex: number | null
    cameraHint: SimContext["cameraHint"]
    statusText: string
  }
}

/** Work set aside, its parts set down where they were, until the operator comes back to it. */
export interface HeldWork {
  task: SimTask
  pausePose: PausePose
  /** What was going on, e.g. "Assembly bench: driving long screw 2". */
  label: string
  /** What the work is, e.g. "Running the line", to name it again once resumed. */
  what: string | null
  /** The scenario it came from, so running that scenario again carries it on. */
  scenarioId: ScenarioId | null
}

function restoreHands(pausePose: PausePose): void {
  for (const paused of pausePose.hands) {
    paused.hand.trackTarget = paused.trackTarget
    paused.hand.targetFingerCurl = paused.targetFingerCurl
    paused.hand.targetFingerDirection.copy(paused.targetFingerDirection)
    paused.hand.isReaching = paused.isReaching
  }
}

function createJobProgress(params: {
  unitCount: number
  jobPlan: JobPlan
}): JobProgress {
  const { unitCount, jobPlan } = params
  return {
    unitCount,
    isOneAtATime: unitCount === 1,
    activeRowIndex: null,
    rowSeconds: jobPlan.rows.map(() => 0),
    rowCompletedCounts: jobPlan.rows.map(() => 0),
    cycleSeconds: 0,
    isJobActive: false,
    isJobComplete: false,
    isOperatorBusy: false,
    isHoldingLooseScrewdriver: false,
    pendingSideJob: null,
  }
}

/** After walking away from a paused task, walk back to where it stopped, then carry on from exactly there. */
function* resumeWhereLeftOff(
  params: { task: SimTask; pausePose: PausePose },
  ctx: SimContext,
): SimTask {
  const { pausePose } = params
  const statusText = ctx.statusText
  ctx.statusText = "Walking back to where you paused"
  yield* walkTo(
    {
      x: pausePose.x,
      z: pausePose.z,
      finalCcwYawRadians: pausePose.ccwYawRadians,
    },
    ctx,
  )
  ctx.statusText = "Picking the work back up"
  yield* unparkWork({ parked: pausePose.parked }, ctx)
  restoreHands(pausePose)
  ctx.progress.isOperatorBusy = pausePose.progress.isOperatorBusy
  ctx.progress.activeRowIndex = pausePose.progress.activeRowIndex
  ctx.cameraHint = pausePose.progress.cameraHint
  ctx.statusText = statusText
  for (;;) {
    const dtSeconds = yield
    if (params.task.next(dtSeconds).done) return
  }
}

/**
 * The unit 322 floor, its benches and the operator, advanced in fixed steps.
 * Has no rendering or DOM dependencies, so it runs headless in tests.
 */
export class ManufacturingSimulation {
  readonly ctx: SimContext
  readonly roomShell: RoomShell
  private activeTask: SimTask | null = null
  /** A printer or label job done while the main task is paused. */
  private sideTask: SimTask | null = null
  /** How many units the next job runs: a full batch or 1 motor start to ship. */
  private unitCount: number = BATCH_SIZE
  private pausePose: PausePose | null = null
  /** Work put aside to do something else, newest last. */
  private heldWork: HeldWork[] = []
  /** The scenario button the running task came from, if any. */
  private activeScenarioId: ScenarioId | null = null
  /** What the running task is, e.g. "Running the line". */
  private activeLabel: string | null = null
  private walkInput: WalkInput = {
    forward: 0,
    right: 0,
    cameraCcwYawRadians: 0,
  }

  /** The full kit (default) or the bare unit in an ESD bag. */
  readonly productLine: ProductLine

  constructor(params: { productLine?: ProductLine } = {}) {
    this.productLine = params.productLine ?? "kit"
    const jobPlan = getJobPlan(this.productLine)
    const tableLayout =
      this.productLine === "bagged"
        ? BARE_UNIT_TABLE_LAYOUT
        : this.productLine === "integrated"
          ? INTEGRATED_TABLE_LAYOUT
          : this.productLine === "bldc"
            ? BLDC_TABLE_LAYOUT
            : KIT_TABLE_LAYOUT
    // The integrated line runs the day's Shopify orders, motor by motor.
    if (this.productLine === "integrated") this.unitCount = SHIFT_MOTOR_COUNT
    // The BLDC line builds the order's assembled panels, no more.
    if (this.productLine === "bldc") this.unitCount = BLDC_UNIT_COUNT
    const scene = new Scene()
    this.roomShell = createRoomShell()
    const operator = createOperator()
    scene.add(this.roomShell.group, operator.group)
    this.ctx = {
      scene,
      world: createWorld({ productLine: this.productLine }),
      operator,
      navGrid: createNavGrid({
        cellSizeM: NAV_GRID_CELL_SIZE_M,
        clearanceM: NAV_GRID_CLEARANCE_M,
        tables: getLayoutPlacements(tableLayout),
      }),
      progress: createJobProgress({ unitCount: this.unitCount, jobPlan }),
      jobPlan,
      tableLayout,
      mode: "simulation",
      statusText: "",
      cameraHint: null,
      soundCues: [],
    }
    scene.add(this.ctx.world.root)
    this.reset()
  }

  get isTaskRunning(): boolean {
    return this.activeTask !== null
  }

  get isSideTaskRunning(): boolean {
    return this.sideTask !== null
  }

  get isTaskPaused(): boolean {
    return this.activeTask !== null && this.pausePose !== null
  }

  /** Work set aside or paused, newest last; each waits at its bench. */
  get heldWorkLabels(): string[] {
    const labels = this.heldWork.map((held) => held.label)
    const { pausePose } = this
    if (pausePose) {
      const doing = pausePose.progress.statusText
      labels.push(
        pausePose.tableId
          ? `${TABLE_PLACEMENTS[pausePose.tableId].label}: ${doing || this.activeLabel || "paused"}`
          : (this.activeLabel ?? (doing || "Paused")),
      )
    }
    return labels
  }

  /** The "Carry on" button: unpause, or go back to the work set aside most recently. */
  carryOn(): boolean {
    if (this.sideTask) return false
    if (this.pausePose) {
      this.setTaskPaused(false)
      return true
    }
    return this.resumeHeldWork()
  }

  /**
   * Put every part back in its starting place and the operator at the door.
   * Anything mid-move or in a hand belongs to the old world and goes with it.
   */
  reset(): void {
    this.activeTask = null
    this.sideTask = null
    this.pausePose = null
    this.heldWork = []
    this.activeScenarioId = null
    const { ctx } = this
    ctx.scene.remove(ctx.world.root)
    ctx.world = createWorld({ productLine: this.productLine })
    ctx.scene.add(ctx.world.root)
    ctx.progress = createJobProgress({
      unitCount: this.unitCount,
      jobPlan: ctx.jobPlan,
    })
    ctx.cameraHint = null
    ctx.soundCues.length = 0
    resetOperator({
      operator: ctx.operator,
      x: OPERATOR_START.xM,
      z: OPERATOR_START.zM,
      ccwYawRadians: OPERATOR_START.ccwYawRadians,
    })
    updateOperatorPose(ctx.operator, 1 / 60)
    for (const cable of ctx.world.cables) updateFlexCable(cable)
  }

  startTask(task: SimTask, label: string | null = null): void {
    this.activeTask = task
    this.activeLabel = label
    this.activeScenarioId = null
    this.pausePose = null
    // Run up to the first yield so the task sets its status immediately.
    if (task.next().done) this.activeTask = null
  }

  /** The scenario running now (not paused), if any. */
  get runningScenarioId(): ScenarioId | null {
    return this.pausePose ? null : this.activeScenarioId
  }

  /** Scenarios stopped part-way, waiting where they were left. */
  get stoppedScenarioIds(): ScenarioId[] {
    const ids = this.heldWork.map((held) => held.scenarioId)
    if (this.pausePose && this.activeScenarioId) ids.push(this.activeScenarioId)
    return ids.filter((id): id is ScenarioId => id !== null)
  }

  /**
   * Run a scenario now. Whatever the operator was doing is set aside exactly
   * as it is (parts set down at its bench) until you go back to it. A
   * scenario stopped earlier carries on from where it stopped. "Run the
   * line" first goes back to everything set aside, then runs the rest.
   * A bench with nothing waiting starts over with the batch ready there.
   */
  startScenario(scenarioId: ScenarioId): void {
    const { ctx } = this
    if (this.activeScenarioId === scenarioId && !this.sideTask) {
      if (this.pausePose) this.setTaskPaused(false)
      return
    }
    if (scenarioId === "run_batch") {
      this.holdActiveTask()
      // Carry on from wherever the line is; start over once everything has shipped.
      if (
        this.heldWork.length === 0 &&
        (ctx.progress.isJobComplete || ctx.progress.isHoldingLooseScrewdriver)
      )
        this.reset()
      const held = this.heldWork.reverse()
      this.heldWork = []
      ctx.statusText = SCENARIO_LABELS.run_batch
      this.startTask(
        runBatchScenario(
          { before: held.map((work) => resumeWhereLeftOff(work, ctx)) },
          ctx,
        ),
        SCENARIO_LABELS.run_batch,
      )
      this.activeScenarioId = this.activeTask ? "run_batch" : null
      return
    }
    const heldIndex = this.heldWork.findIndex(
      (held) => held.scenarioId === scenarioId,
    )
    if (heldIndex !== -1) {
      this.resumeHeldWork({ index: heldIndex })
      return
    }
    const blocker = getScenarioBlocker({ scenarioId }, ctx)
    if (blocker) {
      // Nothing to do there yet: leave the current work alone.
      ctx.statusText = blocker
      return
    }
    if (isBenchScenario(scenarioId) && !hasBenchWork({ scenarioId }, ctx)) {
      // Nothing waiting there: start over with the batch ready at that bench.
      this.startAt(BENCH_SCENARIOS[scenarioId].startId)
    } else this.holdActiveTask()
    ctx.statusText = SCENARIO_LABELS[scenarioId]
    this.startTask(
      createScenarioTask({ scenarioId }, ctx),
      SCENARIO_LABELS[scenarioId],
    )
    this.activeScenarioId = this.activeTask ? scenarioId : null
  }

  /** Stop the running scenario where it is; running it again carries on from there. */
  stopScenario(): void {
    if (!this.activeTask) return
    const label = this.activeLabel
    this.holdActiveTask()
    this.ctx.statusText = label
      ? `Stopped: ${label.toLowerCase()}. Run it again to carry on.`
      : "Stopped. Run it again to carry on."
  }

  /**
   * Set the running (or paused) task aside: set down what's in hand at its
   * bench, free the operator, and remember it to carry on later.
   */
  private holdActiveTask(): void {
    if (this.sideTask && this.pausePose && this.activeTask) {
      // An errand done during a pause: keep the paused work, then hold the errand too.
      this.pushHeldWork({ task: this.activeTask, pausePose: this.pausePose })
      this.activeScenarioId = null
      this.activeTask = this.sideTask
      this.sideTask = null
      this.pausePose = null
    }
    const task = this.activeTask
    if (!task) return
    this.setTaskPaused(true)
    const { pausePose } = this
    if (!pausePose) return
    this.pushHeldWork({ task, pausePose })
    this.activeTask = null
    this.activeScenarioId = null
    this.pausePose = null
    const { ctx } = this
    ctx.progress.isOperatorBusy = false
    ctx.progress.activeRowIndex = null
    ctx.cameraHint = null
    ctx.operator.walkSpeedMps = 0
  }

  private pushHeldWork(params: { task: SimTask; pausePose: PausePose }): void {
    const { task, pausePose } = params
    this.walkAwayFromPausedWork(pausePose)
    const what = this.activeLabel
    const doing = pausePose.progress.statusText
    // At a bench, say what was half-done there; walking between benches, say what the work was.
    const label = pausePose.tableId
      ? `${TABLE_PLACEMENTS[pausePose.tableId].label}: ${doing || what || "paused"}`
      : (what ?? (doing || "Work in progress"))
    this.heldWork.push({
      task,
      pausePose,
      label,
      what,
      scenarioId: this.activeScenarioId,
    })
    this.activeLabel = null
  }

  /**
   * Go back to work set aside: the newest, or the one at `tableId`.
   * Anything running is set aside first. Returns false if nothing was held there.
   */
  resumeHeldWork(
    params: { tableId?: TableId | null; index?: number } = {},
  ): boolean {
    const index =
      params.index ??
      (params.tableId === undefined
        ? this.heldWork.length - 1
        : this.heldWork.findIndex(
            (held) => held.pausePose.tableId === params.tableId,
          ))
    if (index < 0 || index >= this.heldWork.length) return false
    const [held] = this.heldWork.splice(index, 1)
    this.holdActiveTask()
    this.activeTask = resumeWhereLeftOff(held, this.ctx)
    this.activeLabel = held.what
    this.activeScenarioId = held.scenarioId
    this.pausePose = null
    if (this.activeTask.next().done) this.activeTask = null
    return true
  }

  /** Start over with the whole batch ready for one bench, and the operator standing at it. */
  startAt(startId: LineStartId): void {
    const { mode } = this.ctx
    this.reset()
    this.ctx.mode = mode
    setUpLineAt({ startId }, this.ctx)
    this.ctx.progress.isJobActive = startId !== "assembly"
    updateOperatorPose(this.ctx.operator, 1 / 60)
    for (const cable of this.ctx.world.cables) updateFlexCable(cable)
  }

  get jobUnitCount(): number {
    return this.unitCount
  }

  /** Run the full batch or a single motor from now on. Starts the line over. */
  setJobUnitCount(unitCount: number): void {
    const { mode } = this.ctx
    this.unitCount =
      this.productLine === "integrated"
        ? SHIFT_MOTOR_COUNT
        : Math.min(
            this.productLine === "bldc" ? BLDC_UNIT_COUNT : BATCH_SIZE,
            Math.max(1, Math.round(unitCount)),
          )
    this.reset()
    this.ctx.mode = mode
    this.ctx.statusText =
      this.productLine === "integrated"
        ? `Shopify queue: ${SHIFT_ORDERS.length} orders, ${SHIFT_MOTOR_COUNT} motors`
        : this.productLine === "bldc"
          ? this.unitCount === 1
            ? "One at a time: E on the green circle builds a controller; the amber circle takes the tray to the test bench"
            : `JLCPCB order: ${BLDC_ORDER.panelsAssembled} of its ${BLDC_ORDER.panelsMade} panels came assembled`
          : this.unitCount === 1
            ? "One at a time: E on the green circle builds a motor; the amber circle takes the rack to QC"
            : `Full batch: ${this.unitCount} motors`
  }

  /** Finish the running 3D prints now. */
  finishPrintsNow(): void {
    finishPrintsNow(this.ctx)
  }

  /** Fill the label printer's output tray now. */
  printLabelsNow(): void {
    printLabelsNow(this.ctx)
  }

  /** Finish the UV laser's running engraving now. */
  finishEngravingNow(): void {
    finishEngravingNow(this.ctx)
  }

  /**
   * Taking over in game mode pauses whatever the operator was mid-way
   * through, right where it is: walk off to do something else, and E or C
   * there picks it up. Between units the run just stops.
   */
  setMode(mode: SimulationMode): void {
    const { ctx } = this
    ctx.mode = mode
    if (mode === "game") {
      if (this.activeTask && !this.sideTask && !this.pausePose) {
        if (ctx.progress.isOperatorBusy) this.setTaskPaused(true)
        else {
          // Between units nothing is half-done: just hand over.
          this.activeTask = null
          this.activeScenarioId = null
          ctx.operator.walkSpeedMps = 0
        }
      }
      if (!this.activeTask) ctx.statusText = "You have control"
      return
    }
    if (!this.activeTask) ctx.statusText = "Pick a scenario"
  }

  /** Freeze the running task where it is, or carry on from there. */
  setTaskPaused(isPaused: boolean): void {
    const task = this.activeTask
    if (!task) return
    const { operator } = this.ctx
    if (isPaused && !this.pausePose) {
      operator.walkSpeedMps = 0
      this.pausePose = {
        x: operator.position.x,
        z: operator.position.z,
        ccwYawRadians: operator.ccwYawRadians,
        hands: operator.hands.map((hand) => ({
          hand,
          isReaching: hand.isReaching,
          trackTarget: hand.trackTarget,
          targetFingerCurl: hand.targetFingerCurl,
          targetFingerDirection: hand.targetFingerDirection.clone(),
        })),
        hasWalkedAway: false,
        parked: [],
        tableId: getBenchAtOperator(this.ctx),
        progress: {
          isOperatorBusy: this.ctx.progress.isOperatorBusy,
          activeRowIndex: this.ctx.progress.activeRowIndex,
          cameraHint: this.ctx.cameraHint,
          statusText: this.ctx.statusText,
        },
      }
      return
    }
    if (isPaused || !this.pausePose || this.sideTask) return
    const pausePose = this.pausePose
    this.pausePose = null
    if (pausePose.hasWalkedAway)
      this.activeTask = resumeWhereLeftOff({ task, pausePose }, this.ctx)
    else restoreHands(pausePose)
  }

  setWalkInput(walkInput: WalkInput): void {
    this.walkInput = walkInput
  }

  getGameActions(): GameActions {
    return getGameActions(
      {
        isTaskRunning: this.isTaskRunning,
        isTaskPaused: this.isTaskPaused,
        isSideTaskRunning: this.isSideTaskRunning,
        hasWalkedAway: this.pausePose?.hasWalkedAway ?? false,
        heldTableIds: [
          ...this.heldWork.map((held) => held.pausePose.tableId),
          ...(this.pausePose ? [this.pausePose.tableId] : []),
        ],
      },
      this.ctx,
    )
  }

  /**
   * E ("bench") runs the bench, pauses/resumes, or picks up work set aside
   * there; R ("carry") moves what's ready on; F handles the screwdriver;
   * C goes back to the work set aside most recently.
   */
  runGameAction(actionKind: GameActionKind): boolean {
    if (this.ctx.mode !== "game" || this.sideTask) return false
    const actions = this.getGameActions()
    const pausePose = this.pausePose
    if (this.activeTask && (!pausePose || !pausePose.hasWalkedAway)) {
      // Still at the work: E pauses or carries on in place, C carries on.
      if (actionKind === "resume" && !pausePose) return false
      if (actionKind !== "bench" && actionKind !== "resume") return false
      this.setTaskPaused(!pausePose)
      return true
    }
    if (actionKind === "resume") {
      if (pausePose) {
        this.setTaskPaused(false)
        return true
      }
      return this.resumeHeldWork()
    }
    if (actionKind === "bench" && actions.resumeHereLabel) {
      const tableId = getBenchAtOperator(this.ctx)
      if (pausePose && pausePose.tableId === tableId) {
        this.setTaskPaused(false)
        return true
      }
      return this.resumeHeldWork({ tableId })
    }
    if (actionKind === "bench" && actions.sideJobAction) {
      this.startSideTask(actions.sideJobAction)
      return true
    }
    const action =
      actionKind === "bench"
        ? actions.benchAction
        : actionKind === "carry"
          ? actions.carryAction
          : actions.screwdriverAction
    if (!action) {
      // Off the benches, E carries on with the paused work just like C.
      if (actionKind === "bench" && pausePose) {
        this.setTaskPaused(false)
        return true
      }
      return false
    }
    // Walked away from paused work to another bench: set it aside and do this.
    this.holdActiveTask()
    this.startTask(action.createTask(), action.label)
    return true
  }

  /** Advance the simulation by `dtSeconds` of simulated time. */
  step(dtSeconds: number): void {
    const { ctx } = this
    this.advanceEquipment(dtSeconds)
    if (this.activeTask && this.pausePose) {
      this.stepWhilePaused(dtSeconds)
      return
    }
    if (this.activeTask) {
      if (this.activeTask.next(dtSeconds).done) {
        this.activeTask = null
        this.activeScenarioId = null
        // A side job asked for during a task that had no unit boundary left runs now.
        if (ctx.progress.pendingSideJob) this.startTask(runPendingSideJob(ctx))
        else if (this.heldWork.length > 0) {
          // What was set aside waits where it was until you go back to it.
          const waiting = this.heldWork[this.heldWork.length - 1]
          ctx.statusText = `${ctx.statusText}. ${waiting.what ?? waiting.label} is waiting: ${ctx.mode === "game" ? "press C" : "run it"} to carry on.`
        }
      }
    } else if (ctx.mode === "game") {
      applyWalkInput({ walkInput: this.walkInput, dtSeconds }, ctx)
    } else {
      ctx.operator.walkSpeedMps = 0
    }
    const { progress } = ctx
    if (progress.isJobActive) progress.cycleSeconds += dtSeconds
    if (progress.activeRowIndex !== null)
      progress.rowSeconds[progress.activeRowIndex] += dtSeconds
    updateOperatorPose(ctx.operator, dtSeconds)
    for (const cable of ctx.world.cables) updateFlexCable(cable)
  }

  /** Do a printer or label job now, while the main task stays paused; C goes back to it afterwards. */
  private startSideTask(sideJob: SideJob): void {
    const pausePose = this.pausePose
    if (!pausePose) return
    this.walkAwayFromPausedWork(pausePose)
    this.sideTask = sideJob.createTask()
    if (this.sideTask.next().done) this.finishSideTask()
  }

  private finishSideTask(): void {
    this.sideTask = null
    const { ctx } = this
    ctx.progress.isOperatorBusy = false
    ctx.cameraHint = null
    ctx.operator.walkSpeedMps = 0
    ctx.statusText = `${ctx.statusText}. Press C to go back and carry on.`
  }

  /** Set down what was in hand or mid-move and let the arms relax, once per pause. */
  private walkAwayFromPausedWork(pausePose: PausePose): void {
    if (pausePose.hasWalkedAway) return
    pausePose.hasWalkedAway = true
    pausePose.parked = parkHeldWork(this.ctx)
    for (const hand of this.ctx.operator.hands) {
      hand.isReaching = false
      hand.trackTarget = null
    }
  }

  /** Paused: nothing in the task moves and no time is counted, but in game mode the player can walk around. */
  private stepWhilePaused(dtSeconds: number): void {
    const { ctx } = this
    const pausePose = this.pausePose
    if (!pausePose) return
    if (this.sideTask) {
      if (this.sideTask.next(dtSeconds).done) this.finishSideTask()
      if (ctx.progress.isJobActive) ctx.progress.cycleSeconds += dtSeconds
      updateOperatorPose(ctx.operator, dtSeconds)
      for (const cable of ctx.world.cables) updateFlexCable(cable)
      return
    }
    if (ctx.mode === "game")
      applyWalkInput({ walkInput: this.walkInput, dtSeconds }, ctx)
    else ctx.operator.walkSpeedMps = 0
    const distanceM = Math.hypot(
      ctx.operator.position.x - pausePose.x,
      ctx.operator.position.z - pausePose.z,
    )
    if (distanceM > MOVED_WHILE_PAUSED_M) this.walkAwayFromPausedWork(pausePose)
    updateOperatorPose(ctx.operator, dtSeconds)
    for (const cable of ctx.world.cables) updateFlexCable(cable)
  }

  /** Printers and the label printer keep working whatever the operator is doing. */
  private advanceEquipment(dtSeconds: number): void {
    const { ctx } = this
    advancePrinters({ dtSeconds, populate: populatePlate }, ctx)
    advanceUvLaser({ dtSeconds }, ctx)
    const { labelPrinter, cartonLabel, carrierLabel } = ctx.world
    // The carton labels hold the printer while they're being printed.
    const isPrintingCartonLabels = [cartonLabel, carrierLabel].some(
      (label) =>
        label.group.visible && label.group.parent === labelPrinter.group,
    )
    if (isPrintingCartonLabels) return
    labelPrinter.secondsSinceLastSheet += dtSeconds
    if (labelPrinter.secondsSinceLastSheet < LABEL_SHEET_PRINT_SECONDS) return
    labelPrinter.secondsSinceLastSheet = 0
    printLabelSheet(ctx)
  }

  /** Step until the running task finishes or `maxSeconds` of simulated time pass. */
  runUntilIdle(params: { dtSeconds: number; maxSeconds: number }): void {
    for (
      let elapsedSeconds = 0;
      this.activeTask && elapsedSeconds < params.maxSeconds;
      elapsedSeconds += params.dtSeconds
    ) {
      this.step(params.dtSeconds)
    }
  }
}
