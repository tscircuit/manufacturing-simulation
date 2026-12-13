import {
  Group,
  Object3D,
  Quaternion,
  Vector3,
  Box3,
  CatmullRomCurve3,
} from "three"
import { createLabelSprite } from "lib/viewer/create-label-sprite"
import { SHIFT_ORDERS, getUnitInOrder } from "lib/job/shopify-orders"
import { QC_BENCH_SPOTS } from "lib/world/bench-spots"
import { WORK_TABLE, type TableId } from "lib/layout/station-layout"
import { getStationStandPose } from "lib/layout/get-station-stand-pose"
import { findPath } from "lib/navigation/find-path"
import { createNavGrid } from "lib/navigation/nav-grid"
import { updateFlexCable } from "lib/models/flex-cable"
import { WHITE_MAILER_BOX } from "lib/models/white-mailer-box"
import { resetOperator } from "lib/operator/create-operator"
import { updateOperatorPose } from "lib/operator/update-operator-pose"
import { createBoxMesh, createStandardMaterial } from "lib/scene/primitives"
import type { ManufacturingSimulation } from "lib/simulation/manufacturing-simulation"
import type { HudSnapshot } from "lib/viewer/hud-snapshot"
import { solveArm, SHOULDER_FORWARD, type Point } from "./motor-loading"
import { CARRIER_POINTS, createOrderPlatform } from "./order-platform"
const TABLE = WORK_TABLE.topHeightM
const HIGH = TABLE + 0.23
export const TRANSFER_CLEARANCE_M = 0.01
const FINGER_DROP = 0.016
const CARRIER_KEEPER_TOP = TABLE + 0.066
const PACKING_RIM_TOP = TABLE + WHITE_MAILER_BOX.heightM
export const PACKING_DOCK_ALONG = 0
export const PACKING_WORK_Z = 0.24
export const ROBOT_TRAVEL_CLEARANCE = 0.47
const BOX_STOCK_SPOTS = [
  { x: 0.22, z: 0.24 },
  { x: 0.42, z: 0.24 },
  { x: 0.18, z: 0.02 },
]
const TPU_PRESENTERS = {
  lower: { x: -0.22, z: 0.25 },
  upper: { x: -0.22, z: 0.13 },
}
const PARK: Point = [-0.2, HIGH, 0.195]
const UP = new Vector3(0, 1, 0)
const qYaw = (yaw: number) => new Quaternion().setFromAxisAngle(UP, yaw)
const point = (v: Vector3) => v.toArray() as Point
const vec = (p: Point) => new Vector3(...p)
const mix = (a: Point, b: Point, t: number) => point(vec(a).lerp(vec(b), t))
const angle = (a: number, b: number) =>
  Math.atan2(Math.sin(b - a), Math.cos(b - a))
type Entity = {
  id: string
  object: Object3D
  grip: Vector3
  width: number
  box?: boolean
  closed?: boolean
}
type Pose = { position: Vector3; quaternion: Quaternion }
type Destination = Pose & {
  parent: Object3D
  localPosition: Vector3
  localQuaternion: Quaternion
}
type Action = {
  kind:
    | "drive"
    | "turn"
    | "arm"
    | "grip"
    | "release"
    | "check"
    | "lid"
    | "settle"
  label: string
  seconds: number
  transferId?: string
  clearanceHeight?: number
  payloadDrop?: number
  clearanceTop?: number
  tableId?: TableId
  target?: Point
  yaw?: number
  toolYaw?: number
  opening?: number
  entity?: Entity
  destination?: Destination
  settleFrom?: Vector3
  lidFrom?: number
  lidTo?: number
  lid?: Object3D
  contact?: (t: number) => Point
  finish?: () => void
}
/** Kinematic fit study on the original integrated line. Stock is staged before the run. */
export class OrderFulfillmentSimulation {
  readonly scenario = "orders"
  position: Point = [0, 0, 0]
  yaw = 0
  tool: Point = [0, HIGH, 0]
  toolYaw = 0
  jawOpening = 0.0463
  wheelLeft = 0
  wheelRight = 0
  held: string | null = null
  actionIndex = 0
  actionSeconds = 0
  elapsed = 0
  running = true
  fault: string | null = null
  actions: Action[] = []
  selectedOrder = 4
  loaded = 0
  onboard = 0
  delivered = false
  deliveredOrders: number[] = []
  queueIndices: number[] = []
  private usedStock = new Set<Object3D>()
  private outputOccupied = new Set<number>()
  private stock: Entity[] = []
  additions = new Group()
  platform!: ReturnType<typeof createOrderPlatform>
  private heldEntity: Entity | null = null
  private heldRelative = new Quaternion()
  private start!: {
    position: Point
    tool: Point
    yaw: number
    toolYaw: number
    opening: number
  }
  private planPosition: Point = [0, 0, 0]
  private planYaw = 0
  private planTool: Point = [0, HIGH, 0]
  private planToolYaw = 0
  private planJawOpening = 0.0463
  private docked = false
  private planningTable: TableId | null = null
  private payloadDepths = new Map<Object3D, number>()
  private carriers = new Set<Object3D>()
  constructor(
    readonly lab: ManufacturingSimulation,
    orderIndex = 4,
    readonly batchSize = 3,
  ) {
    this.reset(orderIndex)
  }
  get action(): Action | undefined {
    return this.actions[this.actionIndex]
  }
  get complete() {
    return this.actionIndex >= this.actions.length
  }
  get order() {
    return SHIFT_ORDERS[this.selectedOrder]
  }
  focus = () => new Vector3(...this.tool)
  private local(p: Point, base = this.planPosition, yaw = this.planYaw): Point {
    return point(vec(p).applyQuaternion(qYaw(yaw)).add(vec(base)))
  }
  private pose(
    parent: Object3D,
    p: Vector3,
    q = new Quaternion(),
  ): Destination {
    parent.updateWorldMatrix(true, false)
    return {
      parent,
      localPosition: p.clone(),
      localQuaternion: q.clone(),
      position: parent.localToWorld(p.clone()),
      quaternion: parent.getWorldQuaternion(new Quaternion()).multiply(q),
    }
  }
  private poseAt(parentPose: Pose, p: Vector3, q = new Quaternion()): Pose {
    return {
      position: p
        .clone()
        .applyQuaternion(parentPose.quaternion)
        .add(parentPose.position),
      quaternion: parentPose.quaternion.clone().multiply(q),
    }
  }
  private actual(e: Entity): Pose {
    return {
      position: e.object.getWorldPosition(new Vector3()),
      quaternion: e.object.getWorldQuaternion(new Quaternion()),
    }
  }
  private gripPoint(p: Pose, e: Entity) {
    return point(e.grip.clone().applyQuaternion(p.quaternion).add(p.position))
  }
  private add(a: Action) {
    this.actions.push(a)
    if (a.opening !== undefined) this.planJawOpening = a.opening
  }
  private arm(
    label: string,
    target: Point,
    toolYaw = this.planToolYaw,
    opening?: number,
  ) {
    if (
      opening === undefined &&
      vec(target).distanceTo(vec(this.planTool)) < 1e-7 &&
      Math.abs(angle(this.planToolYaw, toolYaw)) < 1e-7
    )
      return
    this.add({
      kind: "arm",
      label,
      target,
      toolYaw,
      opening,
      seconds: Math.max(
        1.2,
        vec(target).distanceTo(vec(this.planTool)) / 0.06,
        Math.abs(angle(this.planToolYaw, toolYaw)) / 0.7,
        opening === undefined
          ? 0
          : Math.abs(opening - this.planJawOpening) / 0.02,
      ),
    })
    this.planTool = [...target]
    this.planToolYaw = toolYaw
  }
  private clearCarrier(height = this.planTool[1]) {
    const p = vec(this.planTool)
      .sub(vec(this.planPosition))
      .applyQuaternion(qYaw(-this.planYaw))
    if (p.z < 0.29)
      this.arm(
        "Withdraw forward of the carrying deck",
        this.local([p.x, height, 0.34]),
        this.planToolYaw,
      )
  }
  private park() {
    this.clearCarrier()
    const forward = this.local([-0.2, HIGH, 0.34])
    this.arm("Clear the column before parking", forward, 0, 0.0463)
    this.arm("Park the complete arm for travel", this.local(PARK), 0)
  }
  private drive(target: Point, reverse = false) {
    const distance = vec(target).distanceTo(vec(this.planPosition))
    if (distance < 1e-6) return
    this.add({
      kind: "drive",
      label: reverse
        ? "Back straight clear of the bench"
        : "Travel through the lab aisle",
      target,
      seconds: distance / 0.12,
    })
    this.planPosition = [...target]
    this.planTool = this.local(PARK)
  }
  private turn(yaw: number) {
    const delta = angle(this.planYaw, yaw)
    if (Math.abs(delta) < 1e-6) return
    this.add({
      kind: "turn",
      label: "Turn in the clear aisle",
      yaw: this.planYaw + delta,
      seconds: Math.abs(delta) / 0.45,
    })
    this.planYaw += delta
    this.planTool = this.local(PARK)
  }
  private go(tableId: TableId, along: number, standoffFromEdgeM = 0.26) {
    const dock = getStationStandPose(
      { tableId, alongTableM: along, standoffFromEdgeM },
      this.lab.ctx.tableLayout,
    )
    if (
      this.docked &&
      Math.hypot(dock.x - this.planPosition[0], dock.z - this.planPosition[2]) <
        0.002 &&
      Math.abs(angle(this.planYaw, dock.ccwYawRadians)) < 0.01
    )
      return
    this.park()
    if (this.docked) {
      this.drive(this.local([0, 0, -0.65]), true)
      this.docked = false
    }
    const yaw = dock.ccwYawRadians
    const retreat: Point = [
      dock.x - Math.sin(yaw) * 0.65,
      0,
      dock.z - Math.cos(yaw) * 0.65,
    ]
    const nav = createNavGrid({
      cellSizeM: 0.075,
      clearanceM: ROBOT_TRAVEL_CLEARANCE,
      tables: Object.values(this.lab.ctx.tableLayout),
    })
    const path = findPath(
      {
        from: { x: this.planPosition[0], z: this.planPosition[2] },
        to: { x: retreat[0], z: retreat[2] },
        clearanceM: ROBOT_TRAVEL_CLEARANCE,
      },
      nav,
    )
    for (const p of path) {
      const heading = Math.atan2(
        p.x - this.planPosition[0],
        p.z - this.planPosition[2],
      )
      this.turn(heading)
      this.drive([p.x, 0, p.z])
    }
    this.turn(yaw)
    this.drive([dock.x, 0, dock.z])
    this.actions.at(-1)!.tableId = tableId
    this.docked = true
    this.planningTable = tableId
  }
  private motorDrop(e: Entity) {
    const cached = this.payloadDepths.get(e.object)
    if (cached !== undefined) return cached
    const gripY = this.gripPoint(this.actual(e), e)[1]
    let minY = new Box3().setFromObject(e.object).min.y
    const cable = this.lab.ctx.world.units.find(
      (u) => u.motor.group === e.object,
    )?.motorCable?.cable
    if (cable) {
      const a = cable.startAnchor,
        b = cable.endAnchor
      a.updateWorldMatrix(true, false)
      b.updateWorldMatrix(true, false)
      const start = a.getWorldPosition(new Vector3()),
        end = b.getWorldPosition(new Vector3())
      const slack = cable.slackOffset.clone()
      if (cable.slackFrame) {
        cable.slackFrame.updateWorldMatrix(true, false)
        slack
          .transformDirection(cable.slackFrame.matrixWorld)
          .multiplyScalar(cable.slackOffset.length())
      }
      // Use the free loop, without the display model's table-floor clamp.
      const curve = new CatmullRomCurve3(
        [
          start,
          start
            .clone()
            .addScaledVector(
              new Vector3(0, 1, 0).transformDirection(a.matrixWorld),
              cable.leadLengthM,
            ),
          start.clone().add(end).multiplyScalar(0.5).add(slack),
          end
            .clone()
            .addScaledVector(
              new Vector3(0, 1, 0).transformDirection(b.matrixWorld),
              cable.leadLengthM,
            ),
          end,
        ],
        false,
        "centripetal",
      )
      for (const p of curve.getPoints(160))
        minY = Math.min(minY, p.y - cable.radiusM)
    }
    const depth = gripY - minY
    this.payloadDepths.set(e.object, depth)
    return depth
  }
  private transferProfile(e: Entity, source: Point, target: Point) {
    if (e.box) return { height: HIGH, drop: e.grip.y, top: 0 }
    const motor = e.width < 0.09
    const drop = motor ? this.motorDrop(e) : e.grip.y
    const top =
      this.planningTable === "assembly_bench"
        ? CARRIER_KEEPER_TOP
        : PACKING_RIM_TOP
    const sourceTop = motor ? source[1] : source[1] + 0.0374 - e.grip.y
    const height = Math.max(
      top + drop + TRANSFER_CLEARANCE_M,
      source[1] + TRANSFER_CLEARANCE_M,
      target[1] + TRANSFER_CLEARANCE_M,
      sourceTop + FINGER_DROP + TRANSFER_CLEARANCE_M,
    )
    if (height > HIGH) throw new Error("Part needs a revised clearance route")
    return { height, drop, top }
  }
  private turnToolClear(yaw: number, height: number, label: string) {
    if (Math.abs(angle(this.planToolYaw, yaw)) < 1e-6) return
    const p = vec(this.planTool)
      .sub(vec(this.planPosition))
      .applyQuaternion(qYaw(-this.planYaw))
    this.arm(
      `Move clear before turning ${label}`,
      this.local([p.x, height, 0.4]),
      this.planToolYaw,
    )
    this.arm(`Turn ${label} clear of the shoulder`, [...this.planTool], yaw)
  }
  private transfer(
    e: Entity,
    from: Pose,
    to: Destination,
    targetWorld: Pose = to,
    options: { pickup?: boolean; release?: boolean } = {},
  ) {
    const source = this.gripPoint(from, e),
      target = this.gripPoint(targetWorld, e)
    const delta = targetWorld.quaternion
      .clone()
      .multiply(from.quaternion.clone().invert())
    const yawDelta = 2 * Math.atan2(delta.y, delta.w)
    const profile = this.transferProfile(e, source, target)
    const height = profile.height
    const approachHeight =
      e.box && options.pickup !== false
        ? Math.min(
            height,
            source[1] -
              e.grip.y +
              WHITE_MAILER_BOX.heightM +
              FINGER_DROP +
              TRANSFER_CLEARANCE_M,
          )
        : height
    const openBoxApproach =
      e.box && !e.closed && options.pickup !== false
        ? Math.min(
            height,
            new Box3().setFromObject(e.object).max.y +
              FINGER_DROP +
              TRANSFER_CLEARANCE_M,
          )
        : approachHeight
    const pickupHeight =
      height - openBoxApproach < 0.005 ? height : openBoxApproach
    const firstAction = this.actions.length
    const startYaw = this.planToolYaw
    const open = Math.min(0.2, e.width + (e.box ? 0.016 : 0.006))
    this.clearCarrier(pickupHeight)
    // Move through the front corridor, at one clearance height, before turning.
    const current = vec(this.planTool)
      .sub(vec(this.planPosition))
      .applyQuaternion(qYaw(-this.planYaw))
    this.arm(
      `Clear the fixture before ${e.id}`,
      this.local([current.x, pickupHeight, 0.34]),
      startYaw,
      options.pickup === false ? undefined : open,
    )
    // TPU uses the short edge; other parts use symmetric X jaws.
    const normal = new Vector3(
      e.width > 0.09 && !e.box ? 0 : 1,
      0,
      e.width > 0.09 && !e.box ? 1 : 0,
    )
      .applyQuaternion(from.quaternion)
      .applyQuaternion(qYaw(-this.planYaw))
    let pickYaw = Math.atan2(-normal.z, normal.x)
    if (pickYaw < -1e-6) pickYaw += Math.PI
    if (pickYaw > Math.PI / 2 + 1e-6) pickYaw -= Math.PI
    if (options.pickup === false) pickYaw = this.planToolYaw
    if (options.pickup !== false) {
      if (!e.box) this.turnToolClear(pickYaw, pickupHeight, e.id)
      const sourceLocal = vec(source)
        .sub(vec(this.planPosition))
        .applyQuaternion(qYaw(-this.planYaw))
      this.arm(
        `Align in front of ${e.id}`,
        this.local([sourceLocal.x, pickupHeight, 0.34]),
        pickYaw,
        open,
      )
      this.arm(
        `Align above ${e.id}`,
        [source[0], pickupHeight, source[2]],
        pickYaw,
        open,
      )
      this.arm(`Lower onto ${e.id}`, source, pickYaw)
      this.add({
        kind: "grip",
        label: `Capture ${e.id}`,
        entity: e,
        opening: e.width,
        seconds: 0.8,
      })
      this.arm(`Lift ${e.id}`, [source[0], height, source[2]], pickYaw)
    }
    const localSource = vec(source)
      .sub(vec(this.planPosition))
      .applyQuaternion(qYaw(-this.planYaw))
    const localTarget = vec(target)
      .sub(vec(this.planPosition))
      .applyQuaternion(qYaw(-this.planYaw))
    const finalYaw = pickYaw + yawDelta
    if (!e.box && Math.abs(angle(pickYaw, finalYaw)) > 1e-6) {
      this.arm(
        `Clear the carrier with ${e.id}`,
        this.local([localSource.x, height, 0.4]),
        pickYaw,
      )
      this.turnToolClear(finalYaw, height, e.id)
    } else if (!e.box || localSource.z < 0.29) {
      this.arm(
        `Clear the carrier with ${e.id}`,
        this.local([localSource.x, height, 0.34]),
        pickYaw,
      )
    }
    if (!e.box || localTarget.z < 0.29)
      this.arm(
        `Approach the carrier outboard with ${e.id}`,
        this.local([localTarget.x, height, 0.34]),
        pickYaw + yawDelta,
      )
    this.arm(
      `Carry ${e.id} above its destination`,
      [target[0], height, target[2]],
      pickYaw + yawDelta,
    )
    const foam = !e.box && e.width > 0.09
    const releasePoint: Point = foam
      ? [
          target[0],
          TABLE + WHITE_MAILER_BOX.heightM + FINGER_DROP + 0.005,
          target[2],
        ]
      : target
    this.arm(
      foam ? `Register ${e.id} in the box mouth` : `Seat ${e.id}`,
      releasePoint,
      pickYaw + yawDelta,
    )
    if (options.release !== false) {
      let releaseDestination = to
      if (foam) {
        const lift = releasePoint[1] - target[1]
        const localPosition = to.localPosition
          .clone()
          .add(new Vector3(0, lift, 0))
        releaseDestination = {
          ...this.pose(to.parent, localPosition, to.localQuaternion),
        }
      }
      this.add({
        kind: "release",
        label: `Release ${e.id}`,
        entity: e,
        destination: releaseDestination,
        opening: open,
        seconds: 0.8,
      })
      if (foam) {
        this.add({
          kind: "settle",
          label: `Let ${e.id} settle inside the carton`,
          entity: e,
          destination: to,
          settleFrom: releaseDestination.localPosition.clone(),
          seconds: 0.45,
        })
        this.arm(
          `Close the empty jaws above ${e.id}`,
          [...this.planTool],
          pickYaw + yawDelta,
          0.0463,
        )
        const press: Point = [
          target[0],
          to.position.y + 0.0374 + FINGER_DROP,
          target[2],
        ]
        this.arm(`Press ${e.id} fully into its seat`, press, pickYaw + yawDelta)
      }
      const withdrawHeight = e.box
        ? Math.max(
            target[1] + TRANSFER_CLEARANCE_M,
            target[1] -
              e.grip.y +
              WHITE_MAILER_BOX.heightM +
              FINGER_DROP +
              TRANSFER_CLEARANCE_M,
          )
        : height
      this.arm(
        `Withdraw from ${e.id}`,
        [target[0], withdrawHeight, target[2]],
        pickYaw + yawDelta,
      )
    }
    for (const action of this.actions.slice(firstAction)) {
      action.transferId = e.id
      action.clearanceHeight = height
      action.payloadDrop = profile.drop
      action.clearanceTop = profile.top
    }
  }

  reset(orderIndex = this.queueIndices[0] ?? this.selectedOrder) {
    if (
      !Number.isInteger(this.batchSize) ||
      this.batchSize < 1 ||
      this.batchSize > 3
    )
      throw new Error("Queue capacity is one to three orders")
    if (!Number.isInteger(orderIndex) || !SHIFT_ORDERS[orderIndex])
      throw new Error("Unknown order")
    this.dispose()
    this.selectedOrder = orderIndex
    this.actions = []
    this.actionIndex = 0
    this.actionSeconds = 0
    this.elapsed = 0
    this.loaded = 0
    this.onboard = 0
    this.delivered = false
    this.deliveredOrders = []
    this.queueIndices = Array.from(
      { length: Math.min(this.batchSize, SHIFT_ORDERS.length - orderIndex) },
      (_, i) => orderIndex + i,
    )
    this.usedStock.clear()
    this.payloadDepths.clear()
    this.planningTable = null
    this.outputOccupied.clear()
    this.held = null
    this.heldEntity = null
    this.carriers.clear()
    this.running = true
    this.fault = null
    this.wheelLeft = this.wheelRight = 0
    this.toolYaw = this.planToolYaw = 0
    this.jawOpening = this.planJawOpening = 0.0463
    this.docked = false
    this.lab.startAt("pack_out")
    this.lab.setMode("simulation")
    const { world, tableLayout, operator } = this.lab.ctx
    const integrated = world.integrated
    if (!integrated) throw new Error("Integrated line required")
    this.additions = new Group()
    this.additions.name = "Order robot fixtures"
    world.root.add(this.additions)
    const assembly = world.tables.assembly_bench,
      pack = world.tables.pack_out_bench,
      ship = world.tables.ship_ready_bench
    const dock = getStationStandPose(
      { tableId: "assembly_bench", alongTableM: 0, standoffFromEdgeM: 0.91 },
      tableLayout,
    )
    this.position = this.planPosition = [dock.x, 0, dock.z]
    this.yaw = this.planYaw = dock.ccwYawRadians
    this.tool = this.planTool = this.local(PARK)
    const insert = integrated.tpuInserts[orderIndex].insert
    const motorQ = insert.motorSpots[0].quaternion.clone()
    const localMotorQ = qYaw(Math.PI).multiply(motorQ)
    const localOffset = new Vector3(0, 0.02, 0).applyQuaternion(localMotorQ)
    this.platform = createOrderPlatform(localMotorQ, localOffset)
    world.root.add(this.platform.root)
    this.syncPlatform()
    const material = createStandardMaterial({ color: 0x197a70, roughness: 0.8 })
    const fixture = (parent: Object3D, name: string, size: Point, p: Point) => {
      const mesh = createBoxMesh({ size, position: p, material })
      mesh.name = name
      parent.add(mesh)
      return mesh
    }
    world.motorFoamStand.group.visible = false
    world.finishedRack.group.visible = false
    // The emptied native rack belongs at QC, clear of the open-box stock area.
    world.tables.qc_bench.add(world.readyRack.group)
    world.readyRack.group.position.copy(QC_BENCH_SPOTS.readyRack)
    world.readyRack.group.quaternion.identity()
    if (typeof document !== "undefined")
      for (const [text, x] of [
        ["BLACK · TESTED", 0.49],
        ["GRAY · TESTED", -0.49],
      ] as const) {
        const label = createLabelSprite({ text, widthM: 0.24 })
        label.position.set(x, TABLE + 0.13, 0.1)
        assembly.add(label)
        this.additions.attach(label)
      }
    const rackCounts = { black: 0, gray: 0 }
    const stock = world.units.slice(0, 12).map((unit, i) => {
      const color = getUnitInOrder(i).order.color,
        index = rackCounts[color]++,
        center = color === "black" ? 0.49 : -0.49
      const p = new Vector3(
        center + ((index % 4) - 1.5) * 0.06,
        TABLE + 0.0404,
        index < 4 ? 0.25 : 0.14,
      )
      assembly.add(unit.motor.group)
      unit.motor.group.position.copy(p)
      unit.motor.group.quaternion.copy(motorQ)
      unit.motor.group.visible = true
      const fixtureRoot = new Group()
      assembly.add(fixtureRoot)
      this.additions.attach(fixtureRoot)
      fixture(
        fixtureRoot,
        `${color} motor rack saddle`,
        [0.035, 0.01925, 0.075],
        [p.x, TABLE + 0.009625, p.z + 0.005],
      )
      return {
        id: `${color} motor ${i + 1}`,
        object: unit.motor.group,
        grip: new Vector3(0, 0.02, 0),
        width: 0.0423,
      } satisfies Entity
    })
    this.stock = stock
    for (const [slot, index] of this.queueIndices.entries()) {
      const box = integrated.orderBoxes[index]
      pack.add(box.group)
      box.group.position.set(
        BOX_STOCK_SPOTS[slot].x,
        TABLE,
        BOX_STOCK_SPOTS[slot].z,
      )
      box.group.quaternion.copy(qYaw(-Math.PI / 2))
      box.group.visible = true
      box.lid.rotation.x = WHITE_MAILER_BOX.lidOpenRadians
      const pair = integrated.tpuInserts[index].insert
      const layer = (this.queueIndices.length - slot - 1) * 0.0374
      pack.add(pair.lower, pair.upper)
      pair.lower.position.set(
        TPU_PRESENTERS.lower.x,
        TABLE + layer,
        TPU_PRESENTERS.lower.z,
      )
      pair.upper.position.set(
        TPU_PRESENTERS.upper.x,
        TABLE + layer,
        TPU_PRESENTERS.upper.z,
      )
      pair.lower.quaternion.identity()
      pair.upper.quaternion.identity()
      pair.lower.visible = pair.upper.visible = true
      const booklet = integrated.booklets[slot]
      if (booklet) {
        box.lid.add(booklet)
        booklet.position.set(0, 0.006, 0.045)
        booklet.rotation.set(0, 0, 0)
        booklet.visible = true
      }
    }
    integrated.lidStickerSheets.forEach((sheet, i) =>
      sheet.group.position.set(-0.7, TABLE + 0.002 + i * 0.002, -0.2),
    )
    for (const { x, z } of Object.values(TPU_PRESENTERS)) {
      const presenter = new Group()
      pack.add(presenter)
      this.additions.attach(presenter)
      fixture(
        presenter,
        "Queue-ordered TPU presenter",
        [0.185, 0.004, 0.105],
        [x, TABLE - 0.002, z],
      )
    }
    const human = getStationStandPose(
      { tableId: "printer_bench", alongTableM: 0.6, standoffFromEdgeM: 0.3 },
      tableLayout,
    )
    resetOperator({ operator, ...human })
    updateOperatorPose(operator, 1 / 60)
    this.syncCables()
    for (const index of this.queueIndices) this.planOrder(index)
    this.park()
    this.selectedOrder = orderIndex
    this.captureStart()
    this.syncCables()
  }
  private boxTrayPose(): Pose {
    return this.poseAt(
      { position: vec(this.planPosition), quaternion: qYaw(this.planYaw) },
      this.platform.boxSeat.position,
      this.platform.boxSeat.quaternion,
    )
  }
  private canReach(pose: Pose, e: Entity) {
    try {
      const p = vec(this.gripPoint(pose, e))
        .sub(vec(this.planPosition))
        .applyQuaternion(qYaw(-this.planYaw))
      solveArm(p.x, p.z - SHOULDER_FORWARD)
      return true
    } catch {
      return false
    }
  }
  private planOrder(orderIndex: number) {
    const order = SHIFT_ORDERS[orderIndex],
      stock = this.stock
    const { world } = this.lab.ctx,
      integrated = world.integrated!
    const assembly = world.tables.assembly_bench,
      pack = world.tables.pack_out_bench,
      ship = world.tables.ship_ready_bench
    const box = integrated.orderBoxes[orderIndex],
      insert = integrated.tpuInserts[orderIndex].insert
    const carton: Entity = {
      id: `${order.orderNumber} carton`,
      object: box.group,
      grip: new Vector3(0, 0.04, 0.03),
      width: WHITE_MAILER_BOX.lengthM,
      box: true,
    }
    const material = createStandardMaterial({ color: 0x197a70, roughness: 0.8 })
    const fixture = (parent: Object3D, name: string, size: Point, p: Point) => {
      const mesh = createBoxMesh({ size, position: p, material })
      mesh.name = name
      parent.add(mesh)
      return mesh
    }
    this.add({
      kind: "check",
      label: `Receive ${order.orderNumber}: ${order.motorCount} ${order.color} motors`,
      seconds: 1,
      finish: () => {
        this.selectedOrder = orderIndex
        this.loaded = 0
        this.delivered = false
        if (
          !box.group.visible ||
          box.lid.rotation.x > -1.8 ||
          !insert.lower.visible ||
          !insert.upper.visible ||
          insert.motorCount !== order.motorCount
        )
          throw new Error("Prepared open box or matched TPU pair missing")
        if (world.units.slice(0, 12).some((u) => u.stage !== "tested"))
          throw new Error("Ready stock must pass QC")
        if (
          stock.filter((e) => e.id.startsWith(order.color) && e.object.visible)
            .length < order.motorCount
        )
          throw new Error("Insufficient tested stock")
      },
    })
    const chosen = stock
      .filter(
        (e) => e.id.startsWith(order.color) && !this.usedStock.has(e.object),
      )
      .slice(0, order.motorCount)
    if (chosen.length !== order.motorCount)
      throw new Error("Not enough stock for the queued orders")
    // One dock covers the neighbouring ready motors, including the second row.
    this.go("assembly_bench", order.color === "black" ? 0.49 : -0.49)
    for (const [i, e] of chosen.entries()) {
      this.usedStock.add(e.object)
      const source = this.actual(e)
      if (!this.canReach(source, e)) {
        const sourceLocal = assembly.worldToLocal(source.position.clone())
        this.go("assembly_bench", sourceLocal.x)
      }
      const dest = this.pose(this.platform.seats[i], new Vector3())
      // Platform is currently at the initial base; calculate its planned dock pose.
      const seat = this.platform.seats[i]
      const plannedCarrier: Pose = {
        position: vec(this.planPosition),
        quaternion: qYaw(this.planYaw),
      }
      const plannedSeat = this.poseAt(
        plannedCarrier,
        seat.position,
        seat.quaternion,
      )
      this.transfer(e, source, dest, plannedSeat)
      this.actions.at(-2)!.finish = () => {
        this.onboard++
        this.carriers.add(e.object)
      }
    }
    this.go("pack_out_bench", PACKING_DOCK_ALONG)
    const packing = this.pose(pack, new Vector3(0, TABLE, PACKING_WORK_Z))
    this.transfer(carton, this.actual(carton), packing)
    const packedBox = packing
    const lidContact = (a: number) =>
      point(
        new Vector3(
          0,
          TABLE + WHITE_MAILER_BOX.heightM + FINGER_DROP - Math.sin(a) * 0.06,
          PACKING_WORK_Z - WHITE_MAILER_BOX.widthM / 2 + Math.cos(a) * 0.06,
        )
          .applyQuaternion(pack.getWorldQuaternion(new Quaternion()))
          .add(pack.getWorldPosition(new Vector3())),
      )
    this.arm(
      "Contact the lid to fold it fully back",
      lidContact(WHITE_MAILER_BOX.lidOpenRadians),
      0,
      0.0463,
    )
    this.add({
      kind: "lid",
      label: "Fold the lid back clear of the jaws",
      lid: box.lid,
      lidFrom: WHITE_MAILER_BOX.lidOpenRadians,
      lidTo: -Math.PI,
      contact: (t) =>
        lidContact(
          WHITE_MAILER_BOX.lidOpenRadians +
            (-Math.PI - WHITE_MAILER_BOX.lidOpenRadians) * t,
        ),
      seconds: 2,
    })
    this.planTool = lidContact(-Math.PI)
    const lowerPose = this.poseAt(packedBox, new Vector3(0, 0.003, 0))
    const lower: Entity = {
      id: `${order.motorCount}-motor lower TPU insert`,
      object: insert.lower,
      grip: new Vector3(0, 0.029, 0),
      width: 0.0986,
    }
    this.transfer(lower, this.actual(lower), {
      ...lowerPose,
      parent: box.group,
      localPosition: new Vector3(0, 0.003, 0),
      localQuaternion: new Quaternion(),
    })
    for (const [i, e] of chosen.entries()) {
      const carrierPose = this.poseAt(
        { position: vec(this.planPosition), quaternion: qYaw(this.planYaw) },
        this.platform.seats[i].position,
        this.platform.seats[i].quaternion,
      )
      const spot = insert.motorSpots[i],
        to = this.poseAt(lowerPose, spot.position, spot.quaternion)
      this.transfer(e, carrierPose, {
        ...to,
        parent: insert.lower,
        localPosition: spot.position.clone(),
        localQuaternion: spot.quaternion.clone(),
      })
      const release = this.actions.at(-2)!
      release.finish = () => {
        this.onboard--
        this.loaded++
        this.carriers.delete(e.object)
      }
    }
    const upper: Entity = {
      id: `${order.motorCount}-motor upper TPU insert`,
      object: insert.upper,
      grip: new Vector3(0, 0.029, 0),
      width: 0.0986,
    }
    const upperPose = this.poseAt(packedBox, new Vector3(0, 0.003 + 0.0374, 0))
    this.transfer(upper, this.actual(upper), {
      ...upperPose,
      parent: box.group,
      localPosition: new Vector3(0, 0.0404, 0),
      localQuaternion: new Quaternion(),
    })
    // A pre-creased lid is pressed shut; carton compliance is not force simulated.
    const lidPoint = (t: number) => {
      const a = -Math.PI * (1 - t)
      return point(
        new Vector3(
          0,
          TABLE + 0.079 + FINGER_DROP - Math.sin(a) * 0.06,
          PACKING_WORK_Z - 0.054 + Math.cos(a) * 0.06,
        )
          .applyQuaternion(pack.getWorldQuaternion(new Quaternion()))
          .add(pack.getWorldPosition(new Vector3())),
      )
    }
    this.arm("Align rigid fingers with lid edge", lidPoint(0), 0, 0.0463)
    this.add({
      kind: "lid",
      lid: box.lid,
      lidFrom: -Math.PI,
      lidTo: 0,
      contact: lidPoint,
      label: "Guide lid down through the folding fixture",
      seconds: 4,
      finish: () => {
        if (this.loaded !== order.motorCount)
          throw new Error("Order incomplete")
      },
    })
    // Store contact path without another scene or animated carton transport.
    const lidAction = this.actions.at(-1)!
    lidAction.target = lidPoint(1)
    this.planTool = lidPoint(1)
    this.arm(
      "Withdraw from closed mailer",
      [
        this.planTool[0],
        TABLE + WHITE_MAILER_BOX.heightM + FINGER_DROP + TRANSFER_CLEARANCE_M,
        this.planTool[2],
      ],
      0,
    )
    const packedCarton: Entity = {
      ...carton,
      id: `${order.orderNumber} packed carton`,
      closed: true,
      grip: new Vector3(0, 0.04, 0),
    }
    const tray = this.boxTrayPose()
    this.transfer(packedCarton, packing, {
      ...tray,
      parent: this.platform.boxSeat,
      localPosition: new Vector3(),
      localQuaternion: new Quaternion(),
    })
    this.add({
      kind: "check",
      label: "Check the next handoff position is empty",
      seconds: 0.5,
      finish: () => {
        const slot = this.queueIndices.indexOf(orderIndex)
        const output = this.pose(
          ship,
          new Vector3((slot - 1) * 0.3, TABLE, 0.24),
        )
        if (
          this.outputOccupied.has(slot) ||
          integrated.orderBoxes.some(
            (candidate) =>
              candidate !== box &&
              candidate.group.visible &&
              candidate.group
                .getWorldPosition(new Vector3())
                .distanceTo(output.position) < 0.12,
          )
        )
          throw new Error(
            "Handoff position occupied — keep the box on the tray",
          )
      },
    })
    this.go(
      "ship_ready_bench",
      (this.queueIndices.indexOf(orderIndex) - 1) * 0.3,
      0.42,
    )
    const fromTray = this.boxTrayPose()
    const slot = this.queueIndices.indexOf(orderIndex)
    const output = this.pose(ship, new Vector3((slot - 1) * 0.3, TABLE, 0.24))
    this.transfer(packedCarton, fromTray, output)
    this.actions.at(-2)!.finish = () => {
      this.outputOccupied.add(slot)
      this.deliveredOrders.push(orderIndex)
      this.delivered = true
      this.carriers.delete(box.group)
    }
  }
  private syncPlatform() {
    this.platform.root.position.set(...this.position)
    this.platform.root.rotation.y = this.yaw
    this.platform.root.updateWorldMatrix(true, true)
  }
  private syncCables() {
    for (const u of this.lab.ctx.world.units)
      if (u.motorCable) updateFlexCable(u.motorCable.cable)
  }
  private captureStart() {
    this.start = {
      position: [...this.position],
      tool: [...this.tool],
      yaw: this.yaw,
      toolYaw: this.toolYaw,
      opening: this.jawOpening,
    }
  }
  private validateTool(p: Point) {
    const v = vec(p).sub(vec(this.position)).applyQuaternion(qYaw(-this.yaw))
    solveArm(v.x, v.z - SHOULDER_FORWARD)
    if (p[1] < TABLE + 0.025 - 1e-6 || p[1] > TABLE + 0.25 + 1e-6)
      throw new Error("Tool exceeds Z stroke")
  }
  step(dt: number) {
    if (!Number.isFinite(dt) || dt < 0) throw new Error("Invalid timestep")
    let left = dt
    try {
      while (left > 1e-9 && this.running && !this.complete && !this.fault) {
        const a = this.action!,
          used = Math.min(left, a.seconds - this.actionSeconds)
        left -= used
        this.elapsed += used
        this.actionSeconds += used
        const t = Math.min(1, this.actionSeconds / a.seconds),
          s = t * t * (3 - 2 * t)
        if (a.kind === "drive" || a.kind === "turn") {
          if (this.held)
            throw new Error("Cannot drive with a part in the gripper")
          if (
            vec(this.start.tool).distanceTo(
              vec(this.local(PARK, this.start.position, this.start.yaw)),
            ) > 0.002
          )
            throw new Error("Park the arm before travel")
          for (const object of this.carriers)
            if (
              !object.visible ||
              !object.parent ||
              !(
                object.parent === this.platform.boxSeat ||
                this.platform.seats.includes(object.parent as Group)
              )
            )
              throw new Error("Carrier retention missing")
          const old = vec(this.position),
            oldYaw = this.yaw
          if (a.kind === "drive")
            this.position = mix(this.start.position, a.target!, t)
          else this.yaw = this.start.yaw + (a.yaw! - this.start.yaw) * t
          const distance = old.distanceTo(vec(this.position)),
            turn = this.yaw - oldYaw
          this.wheelLeft += (distance + turn * 0.185) / 0.0625
          this.wheelRight += (distance - turn * 0.185) / 0.0625
          this.tool = this.local(PARK, this.position, this.yaw)
          this.syncPlatform()
        }
        if (a.kind === "arm") {
          const next = mix(this.start.tool, a.target!, s)
          this.validateTool(next)
          this.tool = next
          this.toolYaw =
            this.start.toolYaw +
            angle(this.start.toolYaw, a.toolYaw ?? this.start.toolYaw) * s
        }
        if (a.kind === "lid") {
          const next = a.contact!(s)
          this.validateTool(next)
          this.tool = next
          if (a.lid) {
            const from = a.lidFrom ?? WHITE_MAILER_BOX.lidOpenRadians
            a.lid.rotation.x = from + ((a.lidTo ?? 0) - from) * s
          }
        }
        if (a.kind === "settle")
          a.entity!.object.position.lerpVectors(
            a.settleFrom!,
            a.destination!.localPosition,
            s,
          )
        if (a.opening !== undefined)
          this.jawOpening =
            this.start.opening + (a.opening - this.start.opening) * s
        if (this.heldEntity) {
          const e = this.heldEntity
          const q = qYaw(this.yaw + this.toolYaw).multiply(this.heldRelative)
          e.object.quaternion.copy(q)
          e.object.position.copy(
            vec(this.tool).sub(e.grip.clone().applyQuaternion(q)),
          )
        }
        if (t >= 1 - 1e-8) {
          if (a.kind === "grip") {
            const e = a.entity!
            if (
              !e.object.visible ||
              vec(this.gripPoint(this.actual(e), e)).distanceTo(
                vec(this.tool),
              ) > 0.002
            )
              throw new Error(`Pickup missing: ${e.id}`)
            this.heldRelative = qYaw(this.yaw + this.toolYaw)
              .invert()
              .multiply(e.object.getWorldQuaternion(new Quaternion()))
            this.lab.ctx.world.root.attach(e.object)
            this.heldEntity = e
            this.held = e.id
            this.carriers.delete(e.object)
          }
          if (a.kind === "release") {
            const e = a.entity!,
              d = a.destination!
            if (this.heldEntity !== e)
              throw new Error("Release without held part")
            const expected = this.pose(
                d.parent,
                d.localPosition,
                d.localQuaternion,
              ),
              actual = this.actual(e)
            if (
              actual.position.distanceTo(expected.position) > 0.002 ||
              actual.quaternion.angleTo(expected.quaternion) > 0.01
            )
              throw new Error(`Destination mismatch: ${e.id}`)
            d.parent.add(e.object)
            e.object.position.copy(d.localPosition)
            e.object.quaternion.copy(d.localQuaternion)
            this.held = null
            this.heldEntity = null
            if (
              d.parent === this.platform.boxSeat ||
              this.platform.seats.includes(d.parent as Group)
            )
              this.carriers.add(e.object)
          }
          a.finish?.()
          this.actionIndex++
          this.actionSeconds = 0
          this.captureStart()
          if (this.complete) this.running = false
        }
      }
    } catch (error) {
      this.fault = error instanceof Error ? error.message : String(error)
      this.running = false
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
      robotOrderIndex: this.queueIndices[0],
      mode: "simulation",
      productLine: "integrated",
      jobUnitCount: 12,
      statusText:
        this.fault ??
        (this.complete
          ? `${this.deliveredOrders.length} orders ready for labeling · boxes placed directly on the handoff bench`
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
      walkingSeconds: this.actions.reduce(
        (total, a, i) =>
          total +
          (a.kind === "drive" || a.kind === "turn"
            ? i < this.actionIndex
              ? a.seconds
              : i === this.actionIndex
                ? this.actionSeconds
                : 0
            : 0),
        0,
      ),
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
        `${this.order.orderNumber} · ${this.order.motorCount} ${this.order.color} motors · ${this.deliveredOrders.length}/${this.queueIndices.length} orders delivered`,
        `On carrier: ${this.onboard}/3 · Packed: ${this.loaded}/${this.order.motorCount}`,
        "Stock: tested motors, erected box, matched TPU pair, booklet in lid pocket",
        "Carton grip force and lid closure need physical cardboard trials",
      ],
      scenarios: [
        {
          scenarioId: "bench_pack_out",
          label: "Pack the order queue",
          detail: this.complete
            ? "Queue complete · boxes on handoff bench"
            : "Direct box grip · up to three orders",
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
    this.platform?.root.removeFromParent()
  }
}
