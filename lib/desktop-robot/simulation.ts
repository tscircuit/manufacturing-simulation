import { Group, Object3D, Quaternion, Vector3, Box3 } from "three"
import { WORK_TABLE } from "lib/layout/station-layout"
import {
  SHIFT_ORDERS,
  SHIFT_MOTOR_COUNT,
  getUnitInOrder,
} from "lib/job/shopify-orders"
import { WHITE_MAILER_BOX } from "lib/models/white-mailer-box"
import { TPU_INSERT } from "lib/models/tpu-insert"
import { updateFlexCable } from "lib/models/flex-cable"
import { resetOperator } from "lib/operator/create-operator"
import { updateOperatorPose } from "lib/operator/update-operator-pose"
import { getStationStandPose } from "lib/layout/get-station-stand-pose"
import { QC_BENCH_SPOTS, PACK_OUT_BENCH_SPOTS } from "lib/world/bench-spots"
import { createBoxMesh, createStandardMaterial } from "lib/scene/primitives"
import type { ManufacturingSimulation } from "lib/simulation/manufacturing-simulation"
import type { HudSnapshot } from "lib/viewer/hud-snapshot"
import type { Point } from "lib/robot-assistance/motor-loading"
import { DESKTOP_ARM, solveDesktopArm } from "./kinematics"
const TABLE = WORK_TABLE.topHeightM,
  UP = new Vector3(0, 1, 0)
const point = (v: Vector3) => v.toArray() as Point,
  vec = (p: Point) => new Vector3(...p)
export const DESKTOP_CELL = {
  baseX: -0.74,
  baseZ: -0.01,
  fillX: -0.8,
  fillZ: 0.305,
  stackAlong: 0.8,
  stackZ: 0.02,
  maxBoxes: 3,
  foamCompressedWidth: 0.085,
} as const
export interface CellPose {
  position: Vector3
  quaternion: Quaternion
}
type Move = {
  kind: "arm" | "grip" | "release" | "check" | "lid"
  label: string
  seconds: number
  target: Point
  opening: number
  toolYaw: number
  during?: (t: number) => void
  contact?: (t: number) => Point
  finish?: () => void
  payloadId?: string
  clearanceTop?: number
}
type Item = {
  id: string
  object: Object3D
  grip: Vector3
  width: number
  foam?: boolean
  sourcePose?: CellPose
  onRelease?: () => void
}
/** Three staged orders; the fixed arm bridges the ends of the existing adjacent benches. */
export class DesktopPackingSimulation {
  readonly additions = new Group()
  position: Point = [0, 0, 0]
  yaw = 0
  tool: Point = [0, 0, 0]
  toolYaw = 0
  jawOpening = 0.118
  stripperStrokeM = 0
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
  deliveredOrders: number[] = []
  queueIndices: number[] = []
  actions: Move[] = []
  private heldObject: Object3D | null = null
  private gripOffset = new Vector3()
  private heldQuaternion = new Quaternion()
  private startTool: Point = [0, 0, 0]
  private startOpening = 0.118
  private startYaw = 0
  private planned: Point = [0, 0, 0]
  constructor(readonly lab: ManufacturingSimulation) {
    this.reset()
  }
  get order() {
    return SHIFT_ORDERS[this.selectedOrder]
  }
  get action(): Move | undefined {
    return this.actions[this.actionIndex]
  }
  get complete() {
    return this.actionIndex >= this.actions.length
  }
  focus = () =>
    vec(this.position).add(
      new Vector3(0, 0.18, 0.12).applyAxisAngle(UP, this.yaw),
    )
  toWorld(local: Point): Point {
    return point(
      vec(local).applyAxisAngle(UP, this.yaw).add(vec(this.position)),
    )
  }
  toLocal(world: Point): Point {
    return point(
      vec(world).sub(vec(this.position)).applyAxisAngle(UP, -this.yaw),
    )
  }
  private pose(parent: Object3D, at: Vector3, q = new Quaternion()): CellPose {
    return {
      position: parent.localToWorld(at.clone()),
      quaternion: parent.getWorldQuaternion(new Quaternion()).multiply(q),
    }
  }
  private append(
    label: string,
    target: Point,
    seconds: number,
    opening = 0.064,
    toolYaw = this.yaw,
    kind: Move["kind"] = "arm",
    extra: Partial<Move> = {},
  ) {
    try {
      solveDesktopArm(this.toLocal(target))
    } catch (error) {
      throw new Error(`${label}: ${this.toLocal(target)} · ${error}`)
    }
    this.actions.push({
      label,
      target: [...target],
      seconds,
      opening,
      toolYaw,
      kind,
      ...extra,
    })
    this.planned = [...target]
  }
  private route(
    label: string,
    target: Point,
    opening: number,
    yaw: number,
    extra: Partial<Move> = {},
  ) {
    const a = this.toLocal(this.planned),
      b = this.toLocal(target),
      dx = b[0] - a[0],
      dz = b[2] - a[2]
    const t = Math.max(
      0,
      Math.min(1, -(a[0] * dx + a[2] * dz) / (dx * dx + dz * dz || 1)),
    )
    if (Math.hypot(a[0] + dx * t, a[2] + dz * t) < 0.2) {
      const y = Math.max(a[1], b[1]),
        r = 0.23,
        aa = Math.atan2(a[0], a[2]),
        bb = Math.atan2(b[0], b[2])
      if (Math.abs(a[1] - y) > 0.001)
        this.append(
          "Level for clearance",
          this.toWorld([a[0], y, a[2]]),
          0.8,
          opening,
          yaw,
        )
      const start = this.toWorld([r * Math.sin(aa), y, r * Math.cos(aa)]),
        end = this.toWorld([r * Math.sin(bb), y, r * Math.cos(bb)])
      this.append(
        "Align with base clearance arc",
        start,
        1,
        opening,
        yaw,
        "arm",
        extra,
      )
      this.append(
        "Sweep around the fixed base",
        end,
        1.5,
        opening,
        yaw,
        "arm",
        {
          ...extra,
          contact: (s) =>
            this.toWorld([
              r * Math.sin(aa + (bb - aa) * s),
              y,
              r * Math.cos(aa + (bb - aa) * s),
            ]),
        },
      )
      this.append(
        "Align with destination",
        this.toWorld([b[0], y, b[2]]),
        1,
        opening,
        yaw,
        "arm",
        extra,
      )
    }
    this.append(label, target, 1.4, opening, yaw, "arm", extra)
  }
  private transfer(
    item: Item,
    destination: CellPose,
    parent: Object3D,
    local: Vector3,
    localQ = new Quaternion(),
    obstacleTop = TABLE + 0.079,
    toolYaw = this.yaw,
  ) {
    const object = item.object
    object.updateWorldMatrix(true, true)
    const source =
        item.sourcePose?.position.clone() ??
        object.getWorldPosition(new Vector3()),
      rotation =
        item.sourcePose?.quaternion.clone() ??
        object.getWorldQuaternion(new Quaternion())
    const offset = item.grip.clone().applyQuaternion(rotation)
    const pick = source.clone().add(offset),
      place = destination.position
        .clone()
        .add(item.grip.clone().applyQuaternion(destination.quaternion))
    const bounds = new Box3().setFromObject(object),
      drop = pick.y - bounds.min.y
    const highY = Math.max(
      pick.y + 0.025,
      place.y + 0.025,
      obstacleTop + drop + DESKTOP_ARM.clearance,
    )
    const ph = pick.clone()
    ph.y = highY
    const dh = place.clone()
    dh.y = highY
    const open = Math.min(0.118, item.width + 0.01),
      grip = item.foam ? DESKTOP_CELL.foamCompressedWidth : item.width
    // Retract vertically before lateral travel; every transfer is checked along its route at runtime.
    const current = vec(this.planned)
    current.y = highY
    this.append(
      `Clear work before ${item.id}`,
      point(current),
      0.8,
      open,
      toolYaw,
    )
    this.route(`Approach ${item.id}`, point(ph), open, toolYaw)
    this.append(`Lower to ${item.id}`, point(pick), 0.8, open, toolYaw)
    this.append(`Grip ${item.id}`, point(pick), 0.7, grip, toolYaw, "grip", {
      during: item.foam
        ? (t) =>
            (object.scale.z =
              1 -
              (1 - DESKTOP_CELL.foamCompressedWidth / TPU_INSERT.widthM) * t)
        : undefined,
      finish: () => {
        this.held = item.id
        this.heldObject = object
        this.gripOffset.copy(offset)
        this.heldQuaternion.copy(rotation)
        this.lab.ctx.world.root.attach(object)
      },
    })
    this.append(
      `Lift ${item.id} with rim clearance`,
      point(ph),
      1,
      grip,
      toolYaw,
      "arm",
      { payloadId: item.id, clearanceTop: obstacleTop },
    )
    this.route(`Transfer ${item.id}`, point(dh), grip, toolYaw, {
      payloadId: item.id,
      clearanceTop: obstacleTop,
    })
    this.append(`Place ${item.id}`, point(place), 1, grip, toolYaw)
    const seatItem = () => {
      parent.add(object)
      object.position.copy(local)
      object.quaternion.copy(localQ)
      this.heldObject = null
      this.held = null
      item.onRelease?.()
    }
    if (item.foam) {
      this.append(
        `Seat ${item.id} under passive stripper`,
        point(place),
        0.5,
        grip,
        toolYaw,
        "release",
        { finish: seatItem },
      )
      const strip = place.clone()
      strip.y += 0.032
      this.append(
        `Strip ${item.id} from fingers`,
        point(strip),
        1,
        grip,
        toolYaw,
        "arm",
        {
          during: (t) => {
            this.stripperStrokeM = 0.032 * t
            // The insert expands only after finger tips clear its upper face.
            const released = Math.max(0, (t - 0.94) / 0.06)
            object.scale.z =
              DESKTOP_CELL.foamCompressedWidth / TPU_INSERT.widthM +
              (1 - DESKTOP_CELL.foamCompressedWidth / TPU_INSERT.widthM) *
                released
          },
          finish: () => object.scale.set(1, 1, 1),
        },
      )
      this.append(
        `Withdraw narrow jaws above the rim`,
        point(dh),
        0.8,
        grip,
        toolYaw,
        "arm",
        { during: (t) => (this.stripperStrokeM = 0.032 * (1 - t)) },
      )
      this.append(`Open clear of the box`, point(dh), 0.5, open, toolYaw)
    } else {
      this.append(
        `Release ${item.id}`,
        point(place),
        0.7,
        open,
        toolYaw,
        "release",
        {
          finish: () => {
            object.scale.set(1, 1, 1)
            seatItem()
          },
        },
      )
      this.append(`Withdraw from ${item.id}`, point(dh), 0.8, open, toolYaw)
    }
  }
  private retimeForHardware() {
    let start = [...this.tool] as Point,
      opening = this.jawOpening
    for (const action of this.actions) {
      let last = solveDesktopArm(this.toLocal(start)),
        maxDerivative = 0
      for (let i = 1; i <= 100; i++) {
        const t = i / 100,
          s = t * t * (3 - 2 * t)
        const p = action.contact
          ? action.contact(s)
          : (start.map((v, k) => v + (action.target[k] - v) * s) as Point)
        const q = solveDesktopArm(this.toLocal(p))
        for (const key of ["yaw", "shoulder", "elbow"] as const) {
          const delta = Math.abs(q[key] - last[key])
          if (delta > Math.PI)
            throw new Error(`${action.label}: path crosses the yaw cable stop`)
          maxDerivative = Math.max(maxDerivative, delta * 100)
        }
        last = q
      }
      action.seconds = Math.max(
        action.seconds,
        maxDerivative / (Math.PI / 6),
        (1.5 * Math.abs(action.opening - opening)) / 0.02,
      )
      start = [...action.target]
      opening = action.opening
    }
  }
  reset(orderIndex = this.selectedOrder) {
    if (!Number.isInteger(orderIndex) || !SHIFT_ORDERS[orderIndex])
      throw new Error("Unknown order")
    this.selectedOrder = orderIndex
    this.actions = []
    this.actionIndex = this.actionSeconds = this.elapsed = this.loaded = 0
    this.deliveredOrders = []
    this.held = null
    this.heldObject = null
    this.running = true
    this.fault = null
    this.queueIndices = Array.from(
      { length: Math.min(3, SHIFT_ORDERS.length - orderIndex) },
      (_, i) => orderIndex + i,
    )
    this.additions.clear()
    this.additions.removeFromParent()
    this.lab.startAt("pack_out")
    this.lab.setMode("simulation")
    const { world, tableLayout, operator } = this.lab.ctx,
      integrated = world.integrated
    if (!integrated) throw new Error("Integrated line required")
    const pack = world.tables.pack_out_bench,
      ship = world.tables.ship_ready_bench
    world.tables.qc_bench.add(world.readyRack.group)
    world.readyRack.group.position.copy(QC_BENCH_SPOTS.readyRack)
    world.readyRack.group.quaternion.identity()
    ship.add(world.packingTote.group)
    world.packingTote.group.position.copy(PACK_OUT_BENCH_SPOTS.tote)
    world.packingTote.group.quaternion.identity()
    this.position = point(
      pack.localToWorld(
        new Vector3(DESKTOP_CELL.baseX, TABLE, DESKTOP_CELL.baseZ),
      ),
    )
    this.yaw = tableLayout.pack_out_bench!.ccwYawRadians
    world.root.add(this.additions)
    integrated.orderBoxes.forEach((b) => (b.group.visible = false))
    integrated.tpuInserts.forEach((p) => {
      p.insert.lower.visible = p.insert.upper.visible = false
    })
    integrated.lidStickerSheets.forEach((s) => (s.group.visible = false))
    integrated.booklets.forEach((b) => (b.visible = false))
    world.labelSheets.forEach((s, i) => {
      world.tables.label_bench.add(s.group)
      s.group.position.set(-0.5, TABLE + 0.002 + i * 0.001, 0.24)
    })
    const material = createStandardMaterial({ color: 0x267b70, roughness: 0.8 })
    const fixture = (
      parent: Object3D,
      name: string,
      size: Point,
      at: Point,
    ) => {
      const m = createBoxMesh({ size, position: at, material })
      m.name = name
      parent.add(m)
      this.additions.attach(m)
    }
    fixture(
      pack,
      "Motor rack for six staged finished products",
      [0.12, 0.008, 0.3],
      [-0.51, TABLE + 0.004, 0.09],
    )
    fixture(
      pack,
      "Fill station locating stop",
      [0.184, 0.008, 0.008],
      [DESKTOP_CELL.fillX, TABLE + 0.004, DESKTOP_CELL.fillZ + 0.058],
    )
    fixture(
      ship,
      "Shipping-stack back stop",
      [0.2, 0.008, 0.008],
      [0.8, TABLE + 0.004, -0.038],
    )
    const fillLocal = new Vector3(
        DESKTOP_CELL.fillX,
        TABLE,
        DESKTOP_CELL.fillZ,
      ),
      fillPose = this.pose(pack, fillLocal)
    const boxStock = [
      [-0.8, 0.25],
      [-0.51, 0.26],
      [-0.8, -0.25],
    ] as const
    let sourceIndex = 0
    for (const [slot, index] of this.queueIndices.entries()) {
      const order = SHIFT_ORDERS[index],
        box = integrated.orderBoxes[index],
        pair = integrated.tpuInserts[index].insert
      pack.add(box.group)
      box.group.visible = true
      box.group.position.set(boxStock[slot][0], TABLE, boxStock[slot][1])
      box.group.quaternion.identity()
      box.lid.rotation.x = -Math.PI
      for (const [foam, upper] of [
        [pair.lower, false],
        [pair.upper, true],
      ] as const) {
        pack.add(foam)
        foam.visible = true
        foam.scale.set(1, 1, 1)
        foam.quaternion.identity()
        foam.position.set(
          upper ? -0.66 : -0.48,
          TABLE +
            (this.queueIndices.length - slot - 1) * TPU_INSERT.halfHeightM,
          upper ? -0.23 : -0.22,
        )
      }
      for (const [i, unit] of world.units
        .slice(0, SHIFT_MOTOR_COUNT)
        .filter((_, i) => getUnitInOrder(i).orderIndex === index)
        .entries()) {
        pack.add(unit.motor.group)
        unit.motor.group.visible = true
        unit.motor.group.quaternion.copy(pair.motorSpots[i].quaternion)
        const x = sourceIndex % 2 === 0 ? -0.54 : -0.48,
          z = -0.11 + Math.floor(sourceIndex / 2) * 0.1
        sourceIndex++
        unit.motor.group.position.set(x, TABLE + 0.03, z)
        world.root.updateWorldMatrix(true, true)
        const bounds = new Box3().setFromObject(unit.motor.group)
        const center = pack.worldToLocal(bounds.getCenter(new Vector3()))
        unit.motor.group.position.z += z - center.z
        unit.motor.group.position.y += TABLE + 0.01 - bounds.min.y
        fixture(
          pack,
          `${order.orderNumber} tested motor saddle`,
          [0.052, 0.01, 0.065],
          [x, TABLE + 0.005, z],
        )
      }
    }
    this.tool = this.planned = this.toWorld([0, 0.17, 0.2])
    this.toolYaw = this.yaw
    this.jawOpening = 0.118
    this.stripperStrokeM = 0
    for (const [slot, index] of this.queueIndices.entries()) {
      const order = SHIFT_ORDERS[index],
        box = integrated.orderBoxes[index],
        pair = integrated.tpuInserts[index].insert
      this.append(
        `Read ${order.orderNumber}: ${order.motorCount} ${order.color} motors + matching TPU pair`,
        this.planned,
        1,
        0.118,
        this.yaw,
        "check",
      )
      this.transfer(
        {
          id: `${order.orderNumber} empty open box`,
          object: box.group,
          grip: new Vector3(0, 0.04, 0),
          width: 0.108,
        },
        fillPose,
        pack,
        fillLocal,
        new Quaternion(),
        TABLE + 0.065,
        this.yaw - Math.PI / 2,
      )
      const lowerLocal = new Vector3(0, 0.003, 0),
        lowerPose = {
          position: fillPose.position.clone().add(lowerLocal),
          quaternion: fillPose.quaternion.clone(),
        }
      this.transfer(
        {
          id: `${order.motorCount}-motor lower TPU for ${order.orderNumber}`,
          object: pair.lower,
          grip: new Vector3(0, 0.0187, 0),
          width: 0.0986,
          foam: true,
        },
        lowerPose,
        box.group,
        lowerLocal,
        new Quaternion(),
        TABLE + 0.079,
        this.yaw - Math.PI / 2,
      )
      const units = world.units
        .slice(0, SHIFT_MOTOR_COUNT)
        .filter((_, i) => getUnitInOrder(i).orderIndex === index)
      for (const [i, unit] of units.entries()) {
        const seat = pair.motorSpots[i],
          dest = {
            position: seat.position
              .clone()
              .applyQuaternion(fillPose.quaternion)
              .add(lowerPose.position),
            quaternion: fillPose.quaternion.clone().multiply(seat.quaternion),
          }
        this.transfer(
          {
            id: `${order.orderNumber} motor ${i + 1}`,
            object: unit.motor.group,
            grip: new Vector3(0, 0.02, 0).add(
              new Vector3(0, 0.012, 0).applyQuaternion(
                dest.quaternion.clone().invert(),
              ),
            ),
            width: 0.0423,
            onRelease: () => this.loaded++,
          },
          dest,
          pair.lower,
          seat.position,
          seat.quaternion,
          TABLE + 0.079,
        )
      }
      const upperLocal = new Vector3(0, 0.003 + TPU_INSERT.halfHeightM, 0),
        upperPose = {
          position: fillPose.position.clone().add(upperLocal),
          quaternion: fillPose.quaternion.clone(),
        }
      this.transfer(
        {
          id: `${order.motorCount}-motor upper TPU for ${order.orderNumber}`,
          object: pair.upper,
          grip: new Vector3(0, 0.0187, 0),
          width: 0.0986,
          foam: true,
        },
        upperPose,
        box.group,
        upperLocal,
        new Quaternion(),
        TABLE + 0.079,
        this.yaw - Math.PI / 2,
      )
      const lidPoint = (t: number) => {
        const a = -Math.PI * (1 - t)
        return point(
          new Vector3(
            0,
            0.079 - Math.sin(a) * 0.08 + 0.01,
            -0.054 + Math.cos(a) * 0.08,
          )
            .applyQuaternion(fillPose.quaternion)
            .add(fillPose.position),
        )
      }
      this.route(
        `Approach ${order.orderNumber} pre-creased lid`,
        lidPoint(0),
        0.02,
        this.yaw,
      )
      this.append(
        `Guide ${order.orderNumber} lid shut (unsealed)`,
        lidPoint(1),
        3,
        0.02,
        this.yaw,
        "lid",
        {
          contact: lidPoint,
          during: (t) => (box.lid.rotation.x = -Math.PI * (1 - t)),
        },
      )
      const high = vec(this.planned)
      high.y = TABLE + 0.16
      this.append("Retract from closed lid", point(high), 0.8, 0.064)
      const stackLocal = new Vector3(
          DESKTOP_CELL.stackAlong,
          TABLE + slot * WHITE_MAILER_BOX.heightM,
          DESKTOP_CELL.stackZ,
        ),
        stackPose = this.pose(ship, stackLocal)
      this.transfer(
        {
          id: `${order.orderNumber} filled box to stack level ${slot + 1}`,
          sourcePose: fillPose,
          object: box.group,
          grip: new Vector3(0, 0.04, 0),
          width: 0.108,
          onRelease: () => this.deliveredOrders.push(index),
        },
        stackPose,
        ship,
        stackLocal,
        new Quaternion(),
        TABLE + slot * WHITE_MAILER_BOX.heightM,
        this.yaw - Math.PI / 2,
      )
    }
    this.route(
      "Park clear of the shipping stack",
      this.toWorld([0, 0.17, 0.2]),
      0.118,
      this.yaw,
    )
    this.retimeForHardware()
    this.startTool = [...this.tool]
    this.startOpening = this.jawOpening
    this.startYaw = this.toolYaw
    const human = getStationStandPose(
      { tableId: "pack_out_bench", alongTableM: 0.65, standoffFromEdgeM: 0.38 },
      tableLayout,
    )
    resetOperator({ operator, ...human })
    updateOperatorPose(operator, 1 / 60)
    this.syncCables()
  }
  private syncCables() {
    // Native wires are world-space tubes: reparenting a motor alone leaves old ghost loops behind.
    const world = this.lab.ctx.world
    for (const unit of world.units)
      if (unit.motorCable) {
        let visible = true
        for (let o: Object3D | null = unit.motor.group; o; o = o.parent)
          visible &&= o.visible
        unit.motorCable.cable.wire.visible = visible
      }
    for (const cable of world.cables) updateFlexCable(cable)
  }
  step(dt: number) {
    if (!Number.isFinite(dt) || dt < 0) throw new Error("Invalid time step")
    if (!this.running || this.complete || this.fault) return
    let remaining = dt
    while (remaining > 1e-9 && this.action) {
      const a = this.action,
        d = Math.min(remaining, a.seconds - this.actionSeconds)
      this.actionSeconds += d
      this.elapsed += d
      remaining -= d
      const t = this.actionSeconds / a.seconds,
        s = t * t * (3 - 2 * t)
      this.tool = a.contact
        ? a.contact(s)
        : (this.startTool.map((v, i) => v + (a.target[i] - v) * s) as Point)
      this.jawOpening = this.startOpening + (a.opening - this.startOpening) * s
      this.toolYaw = this.startYaw + (a.toolYaw - this.startYaw) * s
      try {
        solveDesktopArm(this.toLocal(this.tool))
      } catch (e) {
        this.fault = `${a.label}: ${e}`
        this.running = false
        return
      }
      a.during?.(s)
      if (this.heldObject) {
        this.heldObject.position.copy(vec(this.tool).sub(this.gripOffset))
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
    this.syncCables()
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
      jobUnitCount: this.queueIndices.reduce(
        (n, i) => n + SHIFT_ORDERS[i].motorCount,
        0,
      ),
      statusText:
        this.fault ??
        (this.complete
          ? `${this.deliveredOrders.length} filled boxes stacked for shipping-carton packing`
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
        `${this.deliveredOrders.length}/${this.queueIndices.length} orders stacked · ${this.loaded} motors loaded`,
        "Fixed base at adjacent table ends · stack limited to three closed mailers",
        "MGL17-G50 50:1 / NEMA17 / real RP2040 and USB-PD board CAD",
        "TPU compression, lid closure, carton grip and stack strength require physical trials",
      ],
      scenarios: [
        {
          scenarioId: "bench_pack_out",
          label: "Desktop packing and stacking",
          detail:
            "Empty box → matched TPU → motors → upper TPU → close → stack",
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
