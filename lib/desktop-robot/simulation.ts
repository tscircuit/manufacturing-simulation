import { Group, Object3D, Quaternion, Vector3, Box3 } from "three"
import { QC_BENCH_SPOTS, PACK_OUT_BENCH_SPOTS } from "lib/world/bench-spots"
import { WORK_TABLE } from "lib/layout/station-layout"
import {
  SHIFT_ORDERS,
  SHIFT_MOTOR_COUNT,
  getUnitInOrder,
} from "lib/job/shopify-orders"
import { WHITE_MAILER_BOX } from "lib/models/white-mailer-box"
import { resetOperator } from "lib/operator/create-operator"
import { updateOperatorPose } from "lib/operator/update-operator-pose"
import { getStationStandPose } from "lib/layout/get-station-stand-pose"
import { createBoxMesh, createStandardMaterial } from "lib/scene/primitives"
import type { ManufacturingSimulation } from "lib/simulation/manufacturing-simulation"
import type { HudSnapshot } from "lib/viewer/hud-snapshot"
import type { Point } from "lib/robot-assistance/motor-loading"
import { DESKTOP_ARM, solveDesktopArm } from "./kinematics"
const TABLE = WORK_TABLE.topHeightM
const vector = (p: Point) => new Vector3(...p)
type Move = {
  kind: "arm" | "grip" | "release" | "check"
  label: string
  seconds: number
  target: Point
  opening: number
  toolYaw: number
  finish?: () => void
}
/** A staged desktop cell. It never drives or silently invents box erection / vision. */
export class DesktopPackingSimulation {
  readonly additions = new Group()
  position: Point = [0, 0, 0]
  yaw = 0
  tool: Point = [0, 0, 0]
  toolYaw = 0
  jawOpening = 0.054
  wheelLeft = 0
  wheelRight = 0
  held: string | null = null
  actionIndex = 0
  actionSeconds = 0
  elapsed = 0
  running = true
  fault: string | null = null
  loaded = 0
  selectedOrder = 4
  actions: Move[] = []
  private heldObject: Object3D | null = null
  private gripOffset = new Vector3()
  private heldQuaternion = new Quaternion()
  private startTool: Point = [0, 0, 0]
  private startOpening = 0.054
  private startYaw = 0
  constructor(readonly lab: ManufacturingSimulation) {
    this.reset()
  }
  get order() {
    return SHIFT_ORDERS[this.selectedOrder]
  }
  get action() {
    return this.actions[this.actionIndex]
  }
  get complete() {
    return this.actionIndex >= this.actions.length
  }
  focus = () =>
    vector(this.position).add(
      new Vector3(0, 0.16, 0.15).applyAxisAngle(new Vector3(0, 1, 0), this.yaw),
    )
  toWorld(local: Point): Point {
    return vector(local)
      .applyAxisAngle(new Vector3(0, 1, 0), this.yaw)
      .add(vector(this.position))
      .toArray() as Point
  }
  toLocal(world: Point): Point {
    return vector(world)
      .sub(vector(this.position))
      .applyAxisAngle(new Vector3(0, 1, 0), -this.yaw)
      .toArray() as Point
  }
  reset(orderIndex = this.selectedOrder) {
    if (!Number.isInteger(orderIndex) || !SHIFT_ORDERS[orderIndex])
      throw new Error("Unknown order")
    this.selectedOrder = orderIndex
    this.actions = []
    this.actionIndex = this.actionSeconds = this.elapsed = this.loaded = 0
    this.held = null
    this.heldObject = null
    this.running = true
    this.fault = null
    this.additions.clear()
    this.additions.removeFromParent()
    this.lab.startAt("pack_out")
    this.lab.setMode("simulation")
    const { world, tableLayout, operator } = this.lab.ctx
    const integrated = world.integrated
    if (!integrated) throw new Error("Integrated line required")
    // Restage loose packing stock off the desktop work envelope, retaining its native assets.
    world.tables.qc_bench.add(world.readyRack.group)
    world.readyRack.group.position.copy(QC_BENCH_SPOTS.readyRack)
    world.readyRack.group.quaternion.identity()
    world.tables.ship_ready_bench.add(world.packingTote.group)
    world.packingTote.group.position.copy(PACK_OUT_BENCH_SPOTS.tote)
    world.packingTote.group.quaternion.identity()
    const bench = world.tables.pack_out_bench
    bench.updateWorldMatrix(true, true)
    this.position = bench
      .localToWorld(new Vector3(0, TABLE, DESKTOP_ARM.baseOnBench[2]))
      .toArray() as Point
    this.yaw = tableLayout.pack_out_bench!.ccwYawRadians
    world.root.add(this.additions)
    // Preserve the factory's table, human and layout. Only the packing bench is staged.
    integrated.orderBoxes.forEach((b) => (b.group.visible = false))
    integrated.tpuInserts.forEach((p) => {
      p.insert.lower.visible = false
      p.insert.upper.visible = false
    })
    integrated.lidStickerSheets.forEach((s) => (s.group.visible = false))
    integrated.booklets.forEach((b) => (b.visible = false))
    const box = integrated.orderBoxes[orderIndex]
    bench.add(box.group)
    box.group.position.set(0.18, TABLE, 0.08)
    box.group.quaternion.identity()
    box.group.visible = true
    box.lid.rotation.x = WHITE_MAILER_BOX.lidOpenRadians
    const insert = integrated.tpuInserts[orderIndex].insert
    box.group.add(insert.lower)
    insert.lower.position.set(0, WHITE_MAILER_BOX.boardThicknessM, 0)
    insert.lower.quaternion.identity()
    insert.lower.visible = true
    // Upper insert is left staged for the human; the robot only fills the lower cradle.
    bench.add(insert.upper)
    insert.upper.position.set(0.55, TABLE, 0.15)
    insert.upper.quaternion.identity()
    insert.upper.visible = true
    const material = createStandardMaterial({ color: 0x267b70, roughness: 0.8 })
    const fixture = (name: string, size: Point, at: Point) => {
      const mesh = createBoxMesh({ size, position: at, material })
      mesh.name = name
      bench.add(mesh)
      this.additions.attach(mesh)
    }
    fixture(
      "Desktop cell source rack",
      [0.105, 0.008, 0.3],
      [-0.215, TABLE + 0.004, 0.06],
    )
    // Fixed locating walls contact the box at its base; no floating trays or fork mechanism.
    fixture(
      "Box nest left stop",
      [0.008, 0.008, 0.11],
      [0.18 - 0.096, TABLE + 0.004, 0.08],
    )
    fixture(
      "Box nest front stop",
      [0.185, 0.008, 0.008],
      [0.18, TABLE + 0.004, 0.138],
    )
    let planned = this.toWorld([0, 0.18, 0.2])
    this.tool = [...planned]
    this.toolYaw = this.yaw
    this.jawOpening = 0.054
    const append = (
      label: string,
      target: Point,
      seconds: number,
      opening = 0.054,
      toolYaw = this.yaw,
      kind: Move["kind"] = "arm",
      finish?: () => void,
    ) => {
      solveDesktopArm(this.toLocal(target))
      this.actions.push({
        label,
        target: [...target],
        seconds,
        opening,
        toolYaw,
        kind,
        finish,
      })
      planned = [...target]
    }
    append(
      `Read staged order ${this.order.orderNumber}: ${this.order.motorCount} ${this.order.color} motors`,
      planned,
      1,
      0.054,
      this.yaw,
      "check",
    )
    const motors = world.units
      .slice(0, SHIFT_MOTOR_COUNT)
      .filter((_, i) => getUnitInOrder(i).orderIndex === orderIndex)
    for (const [i, unit] of motors.entries()) {
      const seat = insert.motorSpots[i]
      world.root.updateWorldMatrix(true, true)
      const destination = seat.getWorldPosition(new Vector3())
      const rotation = seat.getWorldQuaternion(new Quaternion())
      // Put a tested, fully assembled motor in a known rack location, axis already horizontal.
      bench.add(unit.motor.group)
      unit.motor.group.quaternion.copy(
        bench.getWorldQuaternion(new Quaternion()).invert().multiply(rotation),
      )
      unit.motor.group.position.set(-0.215, TABLE + 0.023, 0.125 - i * 0.085)
      unit.motor.group.visible = true
      world.root.updateWorldMatrix(true, true)
      let bounds = new Box3().setFromObject(unit.motor.group)
      unit.motor.group.position.y += TABLE + 0.01 - bounds.min.y
      world.root.updateWorldMatrix(true, true)
      bounds = new Box3().setFromObject(unit.motor.group)
      const source = unit.motor.group.getWorldPosition(new Vector3())
      // Pinch the metal body 20 mm back from its mounting face, with pads centred on its side faces.
      const offset = new Vector3(0, 0.02, 0)
        .applyQuaternion(rotation)
        .add(new Vector3(0, 0.012, 0))
      const pick = source.clone().add(offset)
      const place = destination.clone().add(offset)
      fixture(
        `Rack saddle ${i + 1}`,
        [0.052, 0.01, 0.065],
        [-0.215, TABLE + 0.005, 0.125 - i * 0.085],
      )
      const pickHigh = pick.clone()
      const placeHigh = place.clone()
      const transferY = Math.max(
        bounds.max.y + 0.016,
        box.group.getWorldPosition(new Vector3()).y +
          WHITE_MAILER_BOX.heightM +
          0.016,
      )
      pickHigh.y = placeHigh.y = transferY
      // TCP is jaw-pad centre: the jaw tip extends 16 mm lower. Payload extends farther.
      const payloadDrop = Math.max(0, pick.y - bounds.min.y)
      pickHigh.y = placeHigh.y = Math.max(
        transferY,
        box.group.getWorldPosition(new Vector3()).y +
          WHITE_MAILER_BOX.heightM +
          payloadDrop +
          DESKTOP_ARM.clearance,
      )
      append(`Approach rack motor ${i + 1}`, pickHigh.toArray() as Point, 1.4)
      append(`Lower to metal body ${i + 1}`, pick.toArray() as Point, 0.8)
      append(
        `Grip motor ${i + 1} with padded jaws`,
        pick.toArray() as Point,
        0.6,
        0.0423,
        this.yaw,
        "grip",
        () => {
          this.held = `motor ${i + 1}`
          this.heldObject = unit.motor.group
          this.gripOffset.copy(offset)
          this.heldQuaternion.copy(rotation)
          world.root.attach(unit.motor.group)
        },
      )
      append(
        `Lift motor ${i + 1} just above the box rim`,
        pickHigh.toArray() as Point,
        1,
        0.0423,
      )
      append(
        `Transfer motor ${i + 1} over its TPU pocket`,
        placeHigh.toArray() as Point,
        1.6,
        0.0423,
      )
      append(
        `Seat motor ${i + 1} in lower TPU cradle`,
        place.toArray() as Point,
        1,
        0.0423,
      )
      append(
        `Release motor ${i + 1}`,
        place.toArray() as Point,
        0.6,
        0.054,
        this.yaw,
        "release",
        () => {
          insert.lower.attach(unit.motor.group)
          unit.motor.group.position.copy(seat.position)
          unit.motor.group.quaternion.copy(seat.quaternion)
          this.heldObject = null
          this.held = null
          this.loaded++
        },
      )
      append(`Withdraw empty jaws ${i + 1}`, placeHigh.toArray() as Point, 0.9)
    }
    append(
      "Park clear: human fits upper TPU, closes and labels box",
      this.toWorld([0, 0.18, 0.2]),
      1.4,
    )
    this.startTool = [...this.tool]
    this.startOpening = this.jawOpening
    this.startYaw = this.toolYaw
    const human = getStationStandPose(
      { tableId: "pack_out_bench", alongTableM: 0.65, standoffFromEdgeM: 0.38 },
      tableLayout,
    )
    resetOperator({ operator, ...human })
    updateOperatorPose(operator, 1 / 60)
  }
  step(dt: number) {
    if (!Number.isFinite(dt) || dt < 0) throw new Error("Invalid time step")
    if (!this.running || this.complete || this.fault) return
    let remaining = dt
    while (remaining > 1e-9 && this.action) {
      const a = this.action
      const delta = Math.min(remaining, a.seconds - this.actionSeconds)
      this.actionSeconds += delta
      this.elapsed += delta
      remaining -= delta
      const t = this.actionSeconds / a.seconds
      const eased = t * t * (3 - 2 * t)
      this.tool = this.startTool.map(
        (v, i) => v + (a.target[i] - v) * eased,
      ) as Point
      this.jawOpening =
        this.startOpening + (a.opening - this.startOpening) * eased
      this.toolYaw = this.startYaw + (a.toolYaw - this.startYaw) * eased
      try {
        solveDesktopArm(this.toLocal(this.tool))
      } catch (e) {
        this.fault = String(e)
        this.running = false
        return
      }
      if (this.heldObject) {
        this.heldObject.position.copy(vector(this.tool).sub(this.gripOffset))
        this.heldObject.quaternion.copy(this.heldQuaternion)
      }
      if (this.actionSeconds >= a.seconds - 1e-9) {
        a.finish?.()
        this.actionIndex++
        this.actionSeconds = 0
        this.startTool = [...this.tool]
        this.startOpening = this.jawOpening
        this.startYaw = this.toolYaw
      }
    }
  }
  selectScenario() {
    if (this.complete || this.fault) this.reset()
    else this.running = true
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
      desktopRobot: true,
      robotOrderIndex: this.selectedOrder,
      mode: "simulation",
      productLine: "integrated",
      jobUnitCount: this.order.motorCount,
      statusText:
        this.fault ??
        (this.complete
          ? `${this.loaded} motors loaded · human finishing required`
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
      walkingSeconds: 0,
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
        `${this.order.orderNumber} · ${this.loaded}/${this.order.motorCount} ${this.order.color} motors loaded`,
        "Staged rack + open box + lower TPU · fixed desktop base",
        "5 × NEMA17 / RP2040 drivers · USB-PD CM4 compute carrier",
        "Concept only: torque, gripper release and power distribution need validation",
      ],
      scenarios: [
        {
          scenarioId: "bench_pack_out",
          label: "Desktop motor packing",
          detail: "Rack to pre-lined box · 1–3 motors · human finishing",
          state: this.fault
            ? "blocked"
            : this.complete
              ? "ready"
              : this.running
                ? "running"
                : "stopped",
        },
      ],
      heldWork: [],
      isWorking: this.running && !this.complete,
    }
  }
  dispose() {
    this.additions.removeFromParent()
  }
}
