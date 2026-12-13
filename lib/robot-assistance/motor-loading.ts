import { createCarryPlatform, PLATFORM_GRIP_POINT } from "./carry-platform"
import { updateFlexCable } from "lib/models/flex-cable"
import { getStationStandPose } from "lib/layout/get-station-stand-pose"
import { WORK_TABLE } from "lib/layout/station-layout"
import { releaseSlot } from "lib/job/container-slots"
import { NEMA17 } from "lib/models/nema17-motor"
import { WHITE_MAILER_BOX } from "lib/models/white-mailer-box"
import { resetOperator } from "lib/operator/create-operator"
import { updateOperatorPose } from "lib/operator/update-operator-pose"
import { createBoxMesh, createStandardMaterial } from "lib/scene/primitives"
import type { ManufacturingSimulation } from "lib/simulation/manufacturing-simulation"
import type { HudSnapshot } from "lib/viewer/hud-snapshot"
import { PACK_OUT_BENCH_SPOTS } from "lib/world/bench-spots"
import { Group, Quaternion, Vector3, type Object3D } from "three"

export type Point = [number, number, number]
export const ARM_LENGTH = 0.23
export const SHOULDER_FORWARD = 0.19
export const MAST_LIFT = WORK_TABLE.topHeightM - 0.72
const TABLE = WORK_TABLE.topHeightM
const TRAVEL = TABLE + 0.135
const STOW: Point = [-0.2, TRAVEL, 0.195]
export function solveArm(x: number, z: number) {
  const r = Math.hypot(x, z)
  if (r > 2 * ARM_LENGTH + 1e-8 || r < 0.012)
    throw new Error("Target outside the arm workspace")
  const elbow = -Math.acos(
    Math.max(
      -1,
      Math.min(1, (r * r - 2 * ARM_LENGTH ** 2) / (2 * ARM_LENGTH ** 2)),
    ),
  )
  return {
    elbow,
    shoulder:
      Math.atan2(x, z) -
      Math.atan2(
        ARM_LENGTH * Math.sin(elbow),
        ARM_LENGTH + ARM_LENGTH * Math.cos(elbow),
      ),
  }
}
export type RobotTask = "packing" | "carry"
type Action = {
  label: string
  kind: "drive" | "arm" | "check" | "grip" | "release" | "check-retention"
  seconds: number
  target?: Point
  destination?: "box" | "platform"
  reverse?: boolean
}
const lerp = (a: Point, b: Point, t: number) =>
  a.map((v, i) => v + (b[i] - v) * t) as Point

/** Packing and onboard transport use the original line's complete motor and packaging. */
export class MotorLoadingSimulation {
  readonly additions = new Group()
  readonly yaw: number
  readonly dock: Point
  readonly retreat: Point
  readonly unit
  readonly box
  readonly insert
  readonly sourcePosition: Point
  readonly targetPosition: Point
  readonly gripOffset = new Vector3(0, 0.02, 0)
  actions: Action[]
  readonly platform: ReturnType<typeof createCarryPlatform>
  readonly platformTarget: Point
  onPlatform = false
  platformRetained = false
  private readonly packingActions: Action[]
  private readonly carryActions: Action[]
  position: Point
  tool: Point
  toolYaw = 0
  wheelLeft = 0
  wheelRight = 0
  held: string | null = null
  readonly items = [{ id: "motor", kind: "motor" }]
  actionIndex = 0
  actionSeconds = 0
  elapsed = 0
  running = true
  fault: string | null = null
  loaded = false
  humanSeconds = 0
  private start: Point
  private startTool: Point
  private sourceMotorPosition: Vector3
  private readonly motorQuaternion
  constructor(
    readonly lab: ManufacturingSimulation,
    public scenario: RobotTask = "packing",
  ) {
    lab.startAt("pack_out")
    lab.setMode("simulation")
    const { world, tableLayout } = lab.ctx
    if (!world.integrated)
      throw new Error("Robot loader requires the merged integrated-motor line")
    this.unit = world.units[0]
    this.box = world.integrated.orderBoxes[0]
    this.insert = world.integrated.tpuInserts[0].insert
    const pose = getStationStandPose(
      { tableId: "pack_out_bench", alongTableM: 0, standoffFromEdgeM: 0.26 },
      tableLayout,
    )
    this.yaw = pose.ccwYawRadians
    this.dock = [pose.x, 0, pose.z]
    this.retreat = [
      pose.x - Math.sin(this.yaw) * 0.55,
      0,
      pose.z - Math.cos(this.yaw) * 0.55,
    ]
    this.position = [...this.retreat]
    this.tool = this.fromRobot(STOW, this.position)
    this.start = [...this.position]
    this.startTool = [...this.tool]
    const bench = world.tables.pack_out_bench
    bench.add(this.box.group)
    this.box.group.position.copy(PACK_OUT_BENCH_SPOTS.packing)
    this.box.group.quaternion.identity()
    this.box.lid.rotation.x = WHITE_MAILER_BOX.lidOpenRadians
    this.box.group.add(this.insert.lower)
    this.insert.lower.position.set(0, WHITE_MAILER_BOX.boardThicknessM, 0)
    this.insert.lower.quaternion.identity()
    // Retain the actual motor, installed electronics, enclosure, bolts and connected loop.
    releaseSlot({ container: world.readyRack, unitIndex: 0 })
    const seat = this.insert.motorSpots[0]
    this.motorQuaternion = seat.getWorldQuaternion(
      this.unit.motor.group.quaternion.clone(),
    )
    this.gripOffset.applyQuaternion(this.motorQuaternion)
    this.targetPosition = seat
      .getWorldPosition(new Vector3())
      .add(this.gripOffset)
      .toArray() as Point
    this.sourcePosition = this.fromRobot(
      [-0.2, this.targetPosition[1], 0.32],
      this.dock,
    )
    this.sourceMotorPosition = new Vector3(...this.sourcePosition).sub(
      this.gripOffset,
    )
    const rootRotation = new Quaternion().setFromAxisAngle(
      new Vector3(0, 1, 0),
      this.yaw,
    )
    const inverse = rootRotation.clone().invert()
    this.platform = createCarryPlatform(
      inverse.clone().multiply(this.motorQuaternion),
      this.gripOffset.clone().applyQuaternion(inverse),
    )
    world.root.add(this.platform.root)
    this.platformTarget = this.fromRobot(PLATFORM_GRIP_POINT, this.dock)
    this.syncPlatform()
    world.root.add(this.unit.motor.group)
    this.unit.motor.group.position.copy(this.sourceMotorPosition)
    this.unit.motor.group.quaternion.copy(this.motorQuaternion)
    this.makeFixtures(bench)
    world.root.add(this.additions)
    const human = getStationStandPose(
      {
        tableId: "pack_out_bench",
        alongTableM: -0.75,
        standoffFromEdgeM: 0.35,
      },
      tableLayout,
    )
    resetOperator({ operator: lab.ctx.operator, ...human })
    updateOperatorPose(lab.ctx.operator, 1 / 60)
    const high = (p: Point): Point => [p[0], TRAVEL, p[2]]
    const arm = (label: string, target: Point, seconds = 1.5): Action => ({
      label,
      kind: "arm",
      target,
      seconds,
    })
    this.actions = [
      {
        label: "Approach the fixed packing position",
        kind: "drive",
        seconds: 0.55 / 0.15,
        target: this.dock,
      },
      {
        label: "Check prepared box and finished motor",
        kind: "check",
        seconds: 1,
      },
      arm(
        "Unpark forward of the mast",
        this.fromRobot([STOW[0], TRAVEL, 0.34], this.dock),
      ),
      arm(
        "Swing clear of the column",
        this.fromRobot([0, TRAVEL, 0.34], this.dock),
      ),
      arm("Move above the motor nest", high(this.sourcePosition)),
      arm("Lower to the metal motor body", this.sourcePosition),
      { label: "Grip the complete motor", kind: "grip", seconds: 0.8 },
      arm("Lift clear of the nest and box rim", high(this.sourcePosition)),
      arm("Move above the TPU motor seat", high(this.targetPosition), 2),
      arm("Lower the motor into its TPU cradle", this.targetPosition, 2),
      { label: "Release the motor", kind: "release", seconds: 0.8 },
      arm("Withdraw vertically from the box", high(this.targetPosition)),
      arm(
        "Align beside the mast",
        this.fromRobot([STOW[0], TRAVEL, 0.34], this.dock),
      ),
      arm("Stow the arm", this.fromRobot(STOW, this.dock)),
      {
        label: "Back away; motor loading complete",
        kind: "drive",
        reverse: true,
        seconds: 0.55 / 0.15,
        target: this.retreat,
      },
    ]
    this.packingActions = this.actions
    const prefix = this.actions
      .slice(
        0,
        this.actions.findIndex(
          (a) => a.label === "Move above the TPU motor seat",
        ),
      )
      .map((a) =>
        a.kind === "check"
          ? { ...a, label: "Check finished motor is presented" }
          : a.kind === "drive"
            ? { ...a, label: "Approach the motor pickup bench" }
            : a,
      )
    const platformHigh = high(this.platformTarget)
    this.carryActions = [
      ...prefix,
      arm(
        "Move forward of the carrying platform",
        this.fromRobot([PLATFORM_GRIP_POINT[0], TRAVEL, 0.34], this.dock),
      ),
      arm("Move above the onboard nest", platformHigh),
      arm("Seat the motor on the platform", this.platformTarget, 2),
      {
        label: "Release into the retaining nest",
        kind: "release",
        destination: "platform",
        seconds: 0.8,
      },
      {
        label: "Check the platform keepers",
        kind: "check-retention",
        seconds: 0.8,
      },
      arm("Withdraw above the platform", platformHigh),
      arm(
        "Align beside the mast",
        this.fromRobot([STOW[0], TRAVEL, 0.34], this.dock),
      ),
      arm("Stow the arm", this.fromRobot(STOW, this.dock)),
      {
        label: "Carry the motor away on the platform",
        kind: "drive",
        reverse: true,
        seconds: 0.55 / 0.15,
        target: this.retreat,
      },
    ]
    this.actions =
      this.scenario === "carry" ? this.carryActions : this.packingActions
    this.syncCable()
  }
  private syncPlatform() {
    this.platform.root.position.set(...this.position)
    this.platform.root.rotation.y = this.yaw
    this.platform.root.updateWorldMatrix(true, true)
  }
  private syncCable() {
    if (this.unit.motorCable) updateFlexCable(this.unit.motorCable.cable)
  }
  fromRobot(p: Point, base: Point): Point {
    return [
      base[0] + p[0] * Math.cos(this.yaw) + p[2] * Math.sin(this.yaw),
      p[1],
      base[2] - p[0] * Math.sin(this.yaw) + p[2] * Math.cos(this.yaw),
    ]
  }
  get action(): Action | undefined {
    return this.actions[this.actionIndex]
  }
  get complete() {
    return this.actionIndex >= this.actions.length
  }
  focus = () =>
    this.scenario === "carry" && !this.held
      ? this.platform.root.localToWorld(new Vector3(...PLATFORM_GRIP_POINT))
      : new Vector3(...(this.held ? this.tool : this.targetPosition))
  private makeFixtures(bench: Group) {
    const material = createStandardMaterial({ color: 0x197a70, roughness: 0.8 })
    // Four fixed corner stops locate the box; no powered clamps or moving cartons.
    for (const x of [-0.098, 0.098])
      for (const z of [-0.06, 0.06]) {
        const stop = createBoxMesh({ size: [0.008, 0.012, 0.012], material })
        stop.position
          .copy(PACK_OUT_BENCH_SPOTS.packing)
          .add(new Vector3(x, 0.006, z))
        bench.localToWorld(stop.position)
        stop.rotation.y = bench.rotation.y
        this.additions.add(stop)
      }
    // Narrow end supports leave the motor's side faces accessible to the fingers.
    const bottom = -NEMA17.faceSizeM / 2
    const height = this.sourceMotorPosition.y + bottom - TABLE
    const worldNest = new Group()
    worldNest.position.set(
      this.sourceMotorPosition.x,
      TABLE,
      this.sourceMotorPosition.z,
    )
    worldNest.rotation.y = bench.rotation.y
    for (const z of [0.006, 0.032])
      worldNest.add(
        createBoxMesh({
          size: [0.035, height, 0.01],
          position: [0, height / 2, z],
          material,
        }),
      )
    this.additions.add(worldNest)
  }
  private moveTool(target: Point) {
    const dx = target[0] - this.position[0],
      dz = target[2] - this.position[2]
    solveArm(
      dx * Math.cos(this.yaw) - dz * Math.sin(this.yaw),
      dx * Math.sin(this.yaw) + dz * Math.cos(this.yaw) - SHOULDER_FORWARD,
    )
    if (target[1] < TABLE + 0.025 - 1e-8 || target[1] > TABLE + 0.17 + 1e-8)
      throw new Error("Target outside vertical stroke")
    this.tool = target
  }
  step(dt: number) {
    if (!Number.isFinite(dt) || dt < 0) throw new Error("Invalid timestep")
    let left = dt
    while (left > 1e-9 && this.running && !this.complete && !this.fault) {
      const a = this.action!,
        used = Math.min(left, a.seconds - this.actionSeconds)
      left -= used
      this.elapsed += used
      this.actionSeconds += used
      const t = Math.min(1, this.actionSeconds / a.seconds),
        smooth = t * t * (3 - 2 * t)
      if (a.kind === "arm")
        this.moveTool(lerp(this.startTool, a.target!, smooth))
      if (a.kind === "drive") {
        if (this.held) throw new Error("Cannot drive with an unretained motor")
        if (
          this.onPlatform &&
          (!this.platformRetained ||
            this.unit.motor.group.parent !== this.platform.seat ||
            this.platform.keepers.some(
              (k) => !k.visible || k.parent !== this.platform.root,
            ))
        )
          throw new Error("Verify platform retention before driving")
        const expected = this.fromRobot(STOW, this.start)
        if (
          new Vector3(...this.startTool).distanceTo(new Vector3(...expected)) >
          0.002
        )
          throw new Error("Stow before driving")
        const next = lerp(this.start, a.target!, t),
          delta = Math.hypot(
            next[0] - this.position[0],
            next[2] - this.position[2],
          )
        this.wheelLeft += (a.reverse ? -delta : delta) / 0.0625
        this.wheelRight = this.wheelLeft
        this.position = next
        this.syncPlatform()
        this.tool = this.fromRobot(STOW, next)
      }
      if (this.held)
        this.unit.motor.group.position.copy(
          new Vector3(...this.tool).sub(this.gripOffset),
        )
      if (t >= 1 - 1e-8) {
        if (
          a.kind === "check" &&
          ((this.scenario === "packing" &&
            (this.box.lid.rotation.x > -1.8 ||
              this.insert.lower.parent !== this.box.group)) ||
            this.unit.stage !== "tested" ||
            !this.unit.motor.group.visible)
        ) {
          this.fault =
            this.scenario === "packing"
              ? "Prepared box, lower cradle or tested motor is missing — loading stopped"
              : "Tested motor is missing — platform loading stopped"
          this.running = false
          return
        }
        if (a.kind === "check-retention") {
          if (
            !this.onPlatform ||
            this.unit.motor.group.parent !== this.platform.seat ||
            this.platform.keepers.some(
              (k) => !k.visible || k.parent !== this.platform.root,
            )
          ) {
            this.fault = "Platform retention is not confirmed — drive stopped"
            this.running = false
            return
          }
          this.platformRetained = true
        }
        if (a.kind === "grip") {
          const actual = this.unit.motor.group
            .getWorldPosition(new Vector3())
            .add(this.gripOffset)
          if (actual.distanceTo(new Vector3(...this.tool)) > 0.002)
            throw new Error("Gripper misses motor body")
          this.held = "motor"
        }
        if (a.kind === "release") {
          if (a.destination === "platform") {
            this.platform.seat.add(this.unit.motor.group)
            this.unit.motor.group.position.set(0, 0, 0)
            this.unit.motor.group.quaternion.identity()
            this.onPlatform = true
            this.platformRetained = false
          } else {
            this.insert.lower.attach(this.unit.motor.group)
            const seat = this.insert.motorSpots[0]
            this.unit.motor.group.position.copy(seat.position)
            this.unit.motor.group.quaternion.copy(seat.quaternion)
            this.loaded = true
          }
          this.held = null
        }
        this.actionIndex++
        this.actionSeconds = 0
        this.start = [...this.position]
        this.startTool = [...this.tool]
        if (this.complete) this.running = false
      }
    }
    this.syncCable()
  }
  selectScenario(scenario: RobotTask) {
    if (scenario !== this.scenario || this.complete || this.fault)
      this.reset(scenario)
    else this.running = true
  }
  reset(scenario: RobotTask = this.scenario) {
    this.scenario = scenario
    this.actions =
      scenario === "carry" ? this.carryActions : this.packingActions
    this.onPlatform = false
    this.platformRetained = false
    for (const keeper of this.platform.keepers) keeper.visible = true
    this.lab.ctx.world.root.attach(this.unit.motor.group)
    this.unit.motor.group.position.copy(this.sourceMotorPosition)
    this.unit.motor.group.quaternion.copy(this.motorQuaternion)
    this.box.lid.rotation.x = WHITE_MAILER_BOX.lidOpenRadians
    this.unit.motor.group.visible = true
    this.box.group.add(this.insert.lower)
    this.insert.lower.position.set(0, WHITE_MAILER_BOX.boardThicknessM, 0)
    this.insert.lower.quaternion.identity()
    this.position = [...this.retreat]
    this.tool = this.fromRobot(STOW, this.position)
    this.start = [...this.position]
    this.startTool = [...this.tool]
    this.actionIndex = 0
    this.actionSeconds = 0
    this.elapsed = 0
    this.fault = null
    this.held = null
    this.loaded = false
    this.running = true
    this.wheelLeft = 0
    this.wheelRight = 0
    this.syncPlatform()
    this.syncCable()
  }
  hud(
    settings: Pick<
      HudSnapshot,
      "isPaused" | "speed" | "cameraMode" | "isAutoCloseUp" | "isSoundOn"
    >,
  ): HudSnapshot {
    return {
      ...settings,
      robotLoading: true,
      mode: "simulation",
      productLine: "integrated",
      jobUnitCount: 12,
      statusText:
        this.fault ??
        (this.complete
          ? this.scenario === "carry"
            ? "Motor retained on the onboard platform · transport complete"
            : "#1041: complete motor in its TPU cradle · loading finished · box remains open"
          : (this.action?.label ?? "Ready")),
      steps: this.actions.map((a, i) => ({
        label: a.label,
        seconds:
          i < this.actionIndex
            ? a.seconds
            : i === this.actionIndex
              ? this.actionSeconds
              : 0,
        completedCount: i < this.actionIndex ? 1 : 0,
        runCount: 1,
        state:
          i < this.actionIndex
            ? "done"
            : i === this.actionIndex
              ? "active"
              : "pending",
      })),
      walkingSeconds:
        Math.min(this.elapsed, this.actions[0].seconds) +
        (this.complete ? this.actions.at(-1)!.seconds : 0),
      cycleSeconds: this.elapsed,
      benchPromptLabel: null,
      carryPromptLabel: null,
      resumePromptLabel: null,
      screwdriverPromptLabel: null,
      unitsByStage: [],
      labelsAtPackOut: 0,
      printedLabelSheets: 0,
      spacersInBasket: 0,
      printerLines: [
        this.scenario === "carry"
          ? `Platform load: ${this.onPlatform ? 1 : 0}/1 motor · ${this.platformRetained ? "retained" : "awaiting capture"}`
          : `Order #1041 · Motors loaded: ${this.loaded ? 1 : 0}/1`,
        `Human actions during loading: ${this.humanSeconds}`,
        this.scenario === "carry"
          ? "Pick up, retain on platform, stow, then drive"
          : "Prepared before run: open box + lower TPU cradle + motor in nest",
        "Onboard platform stays attached to the robot",
      ],
      scenarios: (
        [
          {
            scenarioId: "bench_pack_out",
            task: "packing",
            label: "Load the finished motor",
            detail: "#1041 · one complete motor into its prepared box",
          },
          {
            scenarioId: "run_batch",
            task: "carry",
            label: "Carry motor on platform",
            detail: "Place in onboard nest, stow and drive away",
          },
        ] as const
      ).map((row) => ({
        scenarioId: row.scenarioId,
        label: row.label,
        detail:
          this.scenario === row.task && this.complete
            ? "Complete. Run stages another demonstration."
            : row.detail,
        state:
          this.scenario !== row.task || this.complete
            ? "ready"
            : this.fault
              ? "blocked"
              : this.running
                ? "running"
                : this.elapsed > 0
                  ? "stopped"
                  : "ready",
      })),
      heldWork: [],
      isWorking: this.running && !this.complete,
    }
  }
  dispose() {
    this.additions.traverse((o) => {
      if ("geometry" in o)
        (o as Object3D & { geometry: { dispose(): void } }).geometry.dispose()
    })
    this.additions.removeFromParent()
    this.platform.root.removeFromParent()
  }
}
