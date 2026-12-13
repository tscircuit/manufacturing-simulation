import { test, expect } from "bun:test"
import { ManufacturingSimulation } from "lib/simulation/manufacturing-simulation"
import {
  OrderFulfillmentSimulation,
  ROBOT_TRAVEL_CLEARANCE,
} from "lib/robot-assistance/order-fulfillment"
import { SHIFT_ORDERS, getUnitInOrder } from "lib/job/shopify-orders"

for (const orderIndex of [0, 2, 4])
  test(`robot fulfils ${SHIFT_ORDERS[orderIndex].orderNumber} without operator input`, () => {
    const lab = new ManufacturingSimulation({ productLine: "integrated" })
    const robot = new OrderFulfillmentSimulation(lab, orderIndex, 1)
    const human = lab.ctx.operator.position.clone()
    for (let i = 0; i < 20000 && !robot.complete && !robot.fault; i++)
      robot.step(0.05)
    expect({ fault: robot.fault, action: robot.action?.label }).toEqual({
      fault: null,
      action: undefined,
    })
    expect(robot.delivered).toBe(true)
    expect(robot.loaded).toBe(robot.order.motorCount)
    expect(robot.onboard).toBe(0)
    expect(lab.ctx.world.integrated!.orderBoxes[orderIndex].group.parent).toBe(
      lab.ctx.world.tables.ship_ready_bench,
    )
    const insert = lab.ctx.world.integrated!.tpuInserts[orderIndex].insert
    const packed = lab.ctx.world.units.filter(
      (u) => u.motor.group.parent === insert.lower,
    )
    expect(packed).toHaveLength(robot.order.motorCount)
    for (const unit of packed) {
      const index = lab.ctx.world.units.indexOf(unit)
      expect(getUnitInOrder(index).order.color).toBe(robot.order.color)
      expect(unit.shippingLabel).toBeNull()
    }
    expect(lab.ctx.operator.position.equals(human)).toBe(true)
  })

import { makeRobot } from "lib/robot-assistance/robot-model"
import { Mesh, Vector3, type Object3D } from "three"
import { OBB } from "three/examples/jsm/math/OBB.js"
function meshEnvelopes(root: Object3D) {
  const parts: { mesh: Mesh; local: OBB }[] = []
  root.traverse((object) => {
    if (!(object instanceof Mesh)) return
    if (!object.geometry.boundingBox) object.geometry.computeBoundingBox()
    const local = new OBB().fromBox3(object.geometry.boundingBox!)
    // Split a nominal 5 mm clearance margin across the two envelopes.
    local.halfSize.addScalar(0.0025)
    parts.push({ mesh: object, local })
  })
  return parts
}

// Three's OBB.applyMatrix4 only translates its centre; extruded sheets have
// off-origin bounds, so transform that centre explicitly when rotating them.
function worldEnvelope(p: ReturnType<typeof meshEnvelopes>[number]) {
  const world = p.local.clone()
  world.center.set(0, 0, 0)
  world.applyMatrix4(p.mesh.matrixWorld)
  world.center.copy(p.local.center).applyMatrix4(p.mesh.matrixWorld)
  return world
}

test("order hand clears the chassis, mast and arm throughout its cycle", () => {
  const s = new OrderFulfillmentSimulation(
      new ManufacturingSimulation({ productLine: "integrated" }),
      4,
    ),
    model = makeRobot(s.lab.ctx.scene)
  const all = [...meshEnvelopes(model.root), ...meshEnvelopes(s.platform.root)]
  const handSet = new Set(
    [...meshEnvelopes(model.wrist), ...meshEnvelopes(model.cameraMount)].map(
      (p) => p.mesh,
    ),
  )
  const hand = all.filter(
    (p) => handSet.has(p.mesh) && p.mesh.name !== "Wrist yaw bearing",
  )
  const obstacles = all.filter((p) => !handSet.has(p.mesh))
  for (let i = 0; i < 20000 && !s.complete && !s.fault; i++) {
    model.update(s)
    model.root.updateWorldMatrix(true, true)
    s.platform.root.updateWorldMatrix(true, true)
    const collisions: string[] = []
    for (const h of hand)
      for (const b of obstacles)
        if (worldEnvelope(h).intersectsOBB(worldEnvelope(b), 1e-9))
          collisions.push(`${h.mesh.name} / ${b.mesh.name}`)
    expect(collisions, `${s.action?.label} at ${s.elapsed.toFixed(2)}`).toEqual(
      [],
    )
    s.step(0.3)
  }
  expect(s.fault).toBeNull()
  expect(s.complete).toBe(true)
}, 120000)

test("missing open box stops before the robot leaves the order station", () => {
  const lab = new ManufacturingSimulation({ productLine: "integrated" }),
    s = new OrderFulfillmentSimulation(lab, 0)
  const start = [...s.position] as [number, number, number]
  lab.ctx.world.integrated!.orderBoxes[0].group.visible = false
  s.step(10)
  expect(s.fault).toContain("box")
  expect(s.position).toEqual(start)
  expect(s.held).toBeNull()
  s.reset(2)
  expect(s.fault).toBeNull()
  expect(s.order.motorCount).toBe(2)
})

test("order routes keep travel and turning clear of the original benches", () => {
  const lab = new ManufacturingSimulation({ productLine: "integrated" }),
    s = new OrderFulfillmentSimulation(lab, 4, 1)
  const tables = Object.values(lab.ctx.tableLayout)
  for (let i = 0; i < 10000 && !s.complete && !s.fault; i++) {
    if (s.action?.kind === "turn" || s.action?.kind === "drive")
      expect(
        isFloorPointFree({
          x: s.position[0],
          z: s.position[2],
          clearanceM: s.action.kind === "turn" ? ROBOT_TRAVEL_CLEARANCE : 0.255,
          tables,
        }),
      ).toBe(true)
    s.step(0.25)
  }
  expect(s.fault).toBeNull()
  expect(s.complete).toBe(true)
})
import { isFloorPointFree } from "lib/navigation/is-floor-point-free"

test("three orders grip boxes directly and adjacent motors use one dock", () => {
  const lab = new ManufacturingSimulation({ productLine: "integrated" }),
    s = new OrderFulfillmentSimulation(lab, 4)
  const world = lab.ctx.world,
    human = lab.ctx.operator.position.clone()
  const firstPickPoses: { position: number[]; yaw: number }[] = []
  const delivered = new Map<number, Vector3>()
  let lastPick = -1
  for (let i = 0; i < 20000 && !s.complete && !s.fault; i++) {
    if (
      s.selectedOrder === 4 &&
      s.action?.kind === "grip" &&
      s.action.entity?.id.startsWith("gray motor") &&
      s.action.entity.object.parent === world.tables.assembly_bench &&
      lastPick !== s.actionIndex
    ) {
      lastPick = s.actionIndex
      firstPickPoses.push({ position: [...s.position], yaw: s.yaw })
    }
    s.step(0.25)
    expect(lab.ctx.world).toBe(world)
    for (const index of s.deliveredOrders) {
      const box = world.integrated!.orderBoxes[index].group
      if (!delivered.has(index))
        delivered.set(index, box.getWorldPosition(new Vector3()))
      expect(box.parent).toBe(world.tables.ship_ready_bench)
      expect(
        box.getWorldPosition(new Vector3()).distanceTo(delivered.get(index)!),
      ).toBeLessThan(1e-8)
    }
  }
  expect({ fault: s.fault, complete: s.complete }).toEqual({
    fault: null,
    complete: true,
  })
  expect(s.deliveredOrders).toEqual([4, 5, 6])
  expect(firstPickPoses).toHaveLength(3)
  expect(
    firstPickPoses.every(
      (p) => JSON.stringify(p) === JSON.stringify(firstPickPoses[0]),
    ),
  ).toBe(true)
  expect(s.platform.boxSeat.children).toHaveLength(0)
  expect(lab.ctx.operator.position.equals(human)).toBe(true)
  const packed = new Set<Object3D>()
  for (const index of s.deliveredOrders) {
    const order = SHIFT_ORDERS[index],
      insert = world.integrated!.tpuInserts[index].insert
    const units = world.units.filter(
      (u) => u.motor.group.parent === insert.lower,
    )
    expect(units).toHaveLength(order.motorCount)
    for (const u of units) {
      expect(packed.has(u.motor.group)).toBe(false)
      packed.add(u.motor.group)
      expect(getUnitInOrder(world.units.indexOf(u)).order.color).toBe(
        order.color,
      )
    }
  }
}, 30000)

test("an occupied handoff position stops the run with its box still on the robot", () => {
  const lab = new ManufacturingSimulation({ productLine: "integrated" }),
    s = new OrderFulfillmentSimulation(lab, 4, 1)
  const obstacle = lab.ctx.world.integrated!.orderBoxes[0].group,
    ship = lab.ctx.world.tables.ship_ready_bench
  ship.add(obstacle)
  obstacle.position.set(-0.3, WORK_TABLE.topHeightM, 0.24)
  obstacle.quaternion.identity()
  obstacle.visible = true
  for (let i = 0; i < 8000 && !s.complete && !s.fault; i++) s.step(0.25)
  expect(s.fault).toContain("Handoff position occupied")
  expect(lab.ctx.world.integrated!.orderBoxes[4].group.parent).toBe(
    s.platform.boxSeat,
  )
  expect(s.deliveredOrders).toEqual([])
})
import { WORK_TABLE } from "lib/layout/station-layout"

test("each order uses one packing dock and keeps its chassis still for boxes, both foams and lid", () => {
  const s = new OrderFulfillmentSimulation(
    new ManufacturingSimulation({ productLine: "integrated" }),
    4,
  )
  const docking = s.actions.filter((a) => a.tableId).map((a) => a.tableId)
  expect(docking).toEqual([
    "assembly_bench",
    "pack_out_bench",
    "ship_ready_bench",
    "assembly_bench",
    "pack_out_bench",
    "ship_ready_bench",
    "assembly_bench",
    "pack_out_bench",
    "ship_ready_bench",
  ])
  let packingPose: { position: number[]; yaw: number } | null = null,
    stops = 0
  for (let i = 0; i < 20000 && !s.complete && !s.fault; i++) {
    if (
      s.action?.kind === "grip" &&
      s.action.entity?.box &&
      !s.action.entity.id.includes("packed") &&
      !packingPose
    ) {
      packingPose = { position: [...s.position], yaw: s.yaw }
      stops++
    }
    if (packingPose) {
      expect(s.position).toEqual(
        packingPose.position as [number, number, number],
      )
      expect(s.yaw).toBe(packingPose.yaw)
      expect(["drive", "turn"].includes(s.action?.kind ?? "")).toBe(false)
      if (s.action?.label === "Check the next handoff position is empty")
        packingPose = null
    }
    s.step(0.25)
  }
  expect(s.fault).toBeNull()
  expect(s.complete).toBe(true)
  expect(stops).toBe(3)
  const lastDock = s.actions
    .map((a) => a.tableId)
    .lastIndexOf("ship_ready_bench")
  expect(
    s.actions
      .slice(lastDock + 1)
      .some((a) => a.kind === "drive" || a.kind === "turn"),
  ).toBe(false)
})

test("the longer folded arm fits inside the planned turning clearance", () => {
  const s = new OrderFulfillmentSimulation(
      new ManufacturingSimulation({ productLine: "integrated" }),
      4,
      1,
    ),
    model = makeRobot(s.lab.ctx.scene)
  model.update(s)
  model.root.updateWorldMatrix(true, true)
  s.platform.root.updateWorldMatrix(true, true)
  let radius = 0
  for (const root of [model.root, s.platform.root])
    root.traverse((object) => {
      if (!(object instanceof Mesh)) return
      object.geometry.computeBoundingBox()
      const b = object.geometry.boundingBox!
      for (const x of [b.min.x, b.max.x])
        for (const y of [b.min.y, b.max.y])
          for (const z of [b.min.z, b.max.z]) {
            const p = model.root.worldToLocal(
              new Vector3(x, y, z).applyMatrix4(object.matrixWorld),
            )
            radius = Math.max(radius, Math.hypot(p.x, p.z))
          }
    })
  expect(radius).toBeLessThan(ROBOT_TRAVEL_CLEARANCE - 0.005)
})

test("motor transfers use measured payload clearance instead of the high park plane", () => {
  const s = new OrderFulfillmentSimulation(
    new ManufacturingSimulation({ productLine: "integrated" }),
    4,
  )
  const moves = s.actions.filter((a) =>
    /^(black|gray) motor \d+$/.test(a.transferId ?? ""),
  )
  expect(moves.length).toBeGreaterThan(0)
  for (const a of moves) {
    expect(a.clearanceHeight!).toBeLessThan(WORK_TABLE.topHeightM + 0.18)
    expect(a.clearanceHeight! - a.clearanceTop! - a.payloadDrop!).toBeCloseTo(
      TRANSFER_CLEARANCE_M,
      7,
    )
    if (a.target)
      expect(a.target[1]).toBeLessThanOrEqual(a.clearanceHeight! + 1e-8)
  }
})

test("carried motors clear the fixtures and low TPU routes avoid the open lid", () => {
  const s = new OrderFulfillmentSimulation(
    new ManufacturingSimulation({ productLine: "integrated" }),
    4,
  )
  let checked = 0,
    foamChecked = 0
  for (let i = 0; i < 15000 && !s.complete && !s.fault; i++) {
    const a = s.action
    if (
      a?.kind === "arm" &&
      s.held &&
      a.clearanceHeight &&
      Math.abs(s.tool[1] - a.clearanceHeight) < 1e-7
    ) {
      const unit = s.lab.ctx.world.units.find(
        (u) =>
          u.motor.group.parent === s.lab.ctx.world.root &&
          new Vector3(...s.tool).distanceTo(
            u.motor.group.localToWorld(new Vector3(0, 0.02, 0)),
          ) < 0.002,
      )
      if (/^(black|gray) motor \d+$/.test(s.held)) {
        expect(unit).toBeDefined()
        const minY = Math.min(
          new Box3().setFromObject(unit!.motor.group).min.y,
          new Box3().setFromObject(unit!.motorCable!.cable.wire).min.y,
        )
        expect(minY).toBeGreaterThanOrEqual(
          a.clearanceTop! + TRANSFER_CLEARANCE_M - 0.001,
        )
        checked++
      }
      if (s.held.includes("TPU insert")) {
        const pair =
          s.lab.ctx.world.integrated!.tpuInserts[s.selectedOrder].insert
        const part = s.held.includes("lower") ? pair.lower : pair.upper
        const lid = s.lab.ctx.world.integrated!.orderBoxes[s.selectedOrder].lid
        const partBounds = new Box3().setFromObject(part)
        // A folded lid's flap and booklet leave empty space inside its whole-group AABB.
        let collision = false
        lid.traverse((o) => {
          if (
            o instanceof Mesh &&
            partBounds.intersectsBox(new Box3().setFromObject(o))
          )
            collision = true
        })
        expect(collision, `Foam/lid at ${a.label}`).toBe(false)
        foamChecked++
      }
    }
    s.step(0.2)
  }
  expect(s.fault).toBeNull()
  expect(s.complete).toBe(true)
  expect(checked).toBeGreaterThan(50)
  expect(foamChecked).toBeGreaterThan(20)
}, 30000)
import { Box3 } from "three"
import { TRANSFER_CLEARANCE_M } from "lib/robot-assistance/order-fulfillment"

test("loose cartons need no pickup base and the padded jaws open to 200 mm", () => {
  const s = new OrderFulfillmentSimulation(
      new ManufacturingSimulation({ productLine: "integrated" }),
      4,
    ),
    model = makeRobot(s.lab.ctx.scene)
  for (const index of s.queueIndices) {
    const box = s.lab.ctx.world.integrated!.orderBoxes[index].group
    expect(box.parent).toBe(s.lab.ctx.world.tables.pack_out_bench)
    expect(box.position.y).toBe(WORK_TABLE.topHeightM)
  }
  const names: string[] = []
  for (const root of [model.root, s.additions, s.platform.root])
    root.traverse((o) => names.push(o.name))
  expect(names.some((n) => /fork|pallet|slotted|box nest/i.test(n))).toBe(false)
  model.update({ ...s, jawOpening: 0.2 })
  model.root.updateWorldMatrix(true, true)
  const pads: Mesh[] = []
  model.tool.traverse((o) => {
    if (o instanceof Mesh && o.name === "Replaceable compliant pad")
      pads.push(o)
  })
  const centers = pads
    .map((p) => model.tool.worldToLocal(p.getWorldPosition(new Vector3())).x)
    .sort((a, b) => a - b)
  expect(centers[1] - centers[0] - 0.002).toBeCloseTo(0.2, 7)
  expect(
    s.actions
      .filter((a) => a.entity?.box && a.kind === "grip")
      .every((a) => a.opening === 0.184),
  ).toBe(true)
})

test("wide jaws clear the cardboard and lid during direct carton transfers", () => {
  const s = new OrderFulfillmentSimulation(
      new ManufacturingSimulation({ productLine: "integrated" }),
      4,
    ),
    model = makeRobot(s.lab.ctx.scene)
  const hand = [
    ...meshEnvelopes(model.wrist),
    ...meshEnvelopes(model.cameraMount),
  ]
  // Contact checks use actual surfaces; the pad faces intentionally touch end walls.
  for (const p of hand) p.local.halfSize.addScalar(-0.0025)
  const boxParts = s.queueIndices.map((index) => {
    const box = s.lab.ctx.world.integrated!.orderBoxes[index]
    const parts = meshEnvelopes(box.lid)
    for (const child of box.group.children)
      if (child instanceof Mesh) parts.push(...meshEnvelopes(child))
    for (const p of parts) p.local.halfSize.addScalar(-0.0025)
    return parts
  })
  let checks = 0
  for (let i = 0; i < 15000 && !s.complete && !s.fault; i++) {
    if (s.action?.transferId?.includes("carton")) {
      model.update(s)
      model.root.updateWorldMatrix(true, true)
      s.lab.ctx.world.root.updateWorldMatrix(true, true)
      const collisions: string[] = []
      for (const h of hand) {
        if (h.mesh.name === "Replaceable compliant pad") continue
        const world = worldEnvelope(h)
        for (const parts of boxParts)
          for (const p of parts)
            if (world.intersectsOBB(worldEnvelope(p), 1e-8))
              collisions.push(`${h.mesh.name} / carton`)
      }
      expect(
        collisions,
        `${s.action.label} at ${s.elapsed.toFixed(2)}`,
      ).toEqual([])
      checks++
    }
    s.step(0.3)
  }
  expect(s.fault).toBeNull()
  expect(s.complete).toBe(true)
  expect(checks).toBeGreaterThan(50)
}, 120000)

import { PLATFORM_DECK_TOP } from "lib/robot-assistance/order-platform"

test("one level deck has a continuous load path and accessible mast fasteners", () => {
  const s = new OrderFulfillmentSimulation(
    new ManufacturingSimulation({ productLine: "integrated" }),
    4,
  )
  const model = makeRobot(s.lab.ctx.scene)
  s.platform.root.position.set(0, 0, 0)
  s.platform.root.rotation.set(0, 0, 0)
  s.platform.root.updateWorldMatrix(true, true)
  model.root.updateWorldMatrix(true, true)
  const parts = meshEnvelopes(s.platform.root)
  const named = (name: string) => parts.filter((p) => p.mesh.name === name)
  const bounds = (name: string) => new Box3().setFromObject(named(name)[0].mesh)
  const deck = bounds("Continuous 4 mm aluminium carrying deck")
  const flange = bounds("Carrier flange against fixed 2020 mast")
  const liner = bounds("Non-slip deck liner")
  expect(deck.max.y).toBeCloseTo(PLATFORM_DECK_TOP, 7)
  expect(liner.min.y).toBeCloseTo(deck.max.y, 7)
  expect(s.platform.boxSeat.position.y).toBeCloseTo(liner.max.y, 7)
  expect(named("Box tray bolted standoff")).toHaveLength(0)
  const mast = meshEnvelopes(model.root).filter(
    (p) =>
      p.mesh.name === "2020 aluminium mast extrusion" && p.mesh.position.x < 0,
  )
  for (const p of mast) {
    const b = new Box3().setFromObject(p.mesh)
    expect(flange.max.x).toBeCloseTo(b.min.x, 7)
    expect(flange.min.y).toBeGreaterThan(b.min.y)
    expect(flange.max.y).toBeLessThan(b.max.y)
  }
  const ribs = named("Welded triangular carrier rib")
  expect(ribs).toHaveLength(2)
  for (const p of ribs) {
    const b = new Box3().setFromObject(p.mesh)
    expect(b.max.y).toBeCloseTo(deck.min.y, 7)
    expect(b.max.x).toBeCloseTo(flange.min.x, 7)
  }
  for (const p of named("Carrier rib return lip"))
    expect(new Box3().setFromObject(p.mesh).max.y).toBeCloseTo(deck.min.y, 7)
  const heads = named("Accessible M5 carrier bolt head")
  expect(heads).toHaveLength(4)
  for (const p of [...heads, ...named("M5 carrier washer")])
    for (const rib of ribs) {
      const a = worldEnvelope(p),
        b = worldEnvelope(rib)
      // Actual surfaces; an Allen key enters normally from the outboard side.
      a.halfSize.addScalar(-0.0025)
      b.halfSize.addScalar(-0.0025)
      expect(a.intersectsOBB(b)).toBe(false)
    }
  const bases = named("Bolted motor saddle base")
  const saddles = named("Printed saddle")
  expect(bases).toHaveLength(3)
  expect(named("M3 saddle retaining bolt head")).toHaveLength(12)
  for (const p of bases)
    expect(new Box3().setFromObject(p.mesh).min.y).toBeCloseTo(deck.max.y, 7)
  for (const [i, p] of saddles.entries()) {
    const b = new Box3().setFromObject(p.mesh)
    expect(b.min.y).toBeCloseTo(deck.max.y + 0.004, 7)
    expect(b.max.y).toBeCloseTo(
      s.platform.seats[Math.floor(i / 2)].position.y - 0.02115,
      7,
    )
  }
})
