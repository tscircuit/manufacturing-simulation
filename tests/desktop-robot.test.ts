import { expect, test } from "bun:test"
import { Group, Vector3, Box3, Mesh } from "three"
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js"
import { ManufacturingSimulation } from "lib/simulation/manufacturing-simulation"
import { DesktopPackingSimulation } from "lib/desktop-robot/simulation"
import {
  DESKTOP_ARM,
  solveDesktopArm,
  desktopForward,
} from "lib/desktop-robot/kinematics"
import { makeDesktopRobot, TOOL_INTERFACE } from "lib/desktop-robot/model"
import {
  createCadDrive,
  cloneCad,
  type DesktopCadAssets,
} from "lib/desktop-robot/cad-assets"
import { SHIFT_ORDERS, getUnitInOrder } from "lib/job/shopify-orders"
import { WORK_TABLE } from "lib/layout/station-layout"
import { WHITE_MAILER_BOX } from "lib/models/white-mailer-box"
const path = new URL("../public/desktop-robot/cad/", import.meta.url)
const loader = new GLTFLoader()
const [motor, controller, motherboard] = await Promise.all(
  ["nema17-motor.glb", "nema17-controller.glb", "usb-pd-cm4-carrier.glb"].map(
    async (file) =>
      (
        await loader.parseAsync(
          await Bun.file(new URL(file, path)).arrayBuffer(),
          "",
        )
      ).scene,
  ),
)
const assets: DesktopCadAssets = {
  motor,
  controller,
  motherboard,
  gearbox: await Bun.file(new URL("mgl17-joint.json", path)).json(),
}
for (const first of [0, 4, 7])
  test(`desktop packs and stacks the staged queue starting ${SHIFT_ORDERS[first].orderNumber}`, () => {
    const lab = new ManufacturingSimulation({ productLine: "integrated" }),
      cell = new DesktopPackingSimulation(lab)
    cell.reset(first)
    const model = makeDesktopRobot(new Group(), assets),
      base = cell.position.slice() as typeof cell.position,
      human = lab.ctx.operator.position.clone()
    let n = 0
    const compressed = new Set<string>()
    while (!cell.complete && !cell.fault && n++ < 5000) {
      cell.step(0.15)
      expect(cell.position).toEqual(base)
      const local = cell.toLocal(cell.tool),
        pose = solveDesktopArm(local)
      expect(
        new Vector3(...desktopForward(pose)).distanceTo(new Vector3(...local)),
      ).toBeLessThan(1e-8)
      if (n % 8 === 0) {
        model.update(cell)
        model.root.updateWorldMatrix(true, true)
        expect(
          model.root
            .getObjectByName("Jaw pad TCP")!
            .getWorldPosition(new Vector3())
            .distanceTo(new Vector3(...cell.tool)),
        ).toBeLessThan(1e-8)
        const flange = model.root.getObjectByName(
          "Tool mounting plate with real through holes",
        )!
        expect(
          Math.abs(
            new Vector3(0, 0, 1).transformDirection(flange.matrixWorld).y,
          ),
        ).toBeCloseTo(1, 6)
      }
      if (cell.held?.includes("TPU")) {
        compressed.add(cell.held)
        if (cell.action?.kind !== "release")
          expect(cell.jawOpening).toBeCloseTo(0.085, 6)
      }
    }
    expect({ fault: cell.fault, action: cell.action?.label }).toEqual({
      fault: null,
      action: undefined,
    })
    expect(cell.complete).toBe(true)
    expect(cell.deliveredOrders).toEqual(cell.queueIndices)
    expect(cell.loaded).toBe(
      cell.queueIndices.reduce((n, i) => n + SHIFT_ORDERS[i].motorCount, 0),
    )
    expect(compressed.size).toBe(cell.queueIndices.length * 2)
    expect(lab.ctx.operator.position.equals(human)).toBe(true)
    for (const [slot, index] of cell.queueIndices.entries()) {
      const box = lab.ctx.world.integrated!.orderBoxes[index],
        pair = lab.ctx.world.integrated!.tpuInserts[index].insert
      expect(box.group.parent).toBe(lab.ctx.world.tables.ship_ready_bench)
      expect(box.group.position.y).toBeCloseTo(
        WORK_TABLE.topHeightM + slot * WHITE_MAILER_BOX.heightM,
        8,
      )
      expect(box.lid.rotation.x).toBeCloseTo(0, 10)
      expect(pair.lower.parent).toBe(box.group)
      expect(pair.upper.parent).toBe(box.group)
      expect(pair.lower.scale.z).toBe(1)
      expect(pair.upper.scale.z).toBe(1)
      const packed = lab.ctx.world.units.filter(
        (u) => u.motor.group.parent === pair.lower,
      )
      expect(packed).toHaveLength(SHIFT_ORDERS[index].motorCount)
      for (const [i, u] of packed.entries()) {
        expect(getUnitInOrder(lab.ctx.world.units.indexOf(u)).orderIndex).toBe(
          index,
        )
        expect(
          u.motor.group.position.distanceTo(pair.motorSpots[i].position),
        ).toBeLessThan(1e-8)
        const cable = u.motorCable!.cable
        const start = cable.startAnchor.getWorldPosition(new Vector3())
        expect(cable.lastPose.slice(0, 3)).toEqual(start.toArray())
      }
    }
  }, 30000)
test("real electronics and drawing-based MGL17 interfaces use distinct supported-joint and base parts", () => {
  const model = makeDesktopRobot(new Group(), assets)
  expect(model.drives).toHaveLength(5)
  expect(model.drives.filter((d) => d.mode !== "direct")).toHaveLength(3)
  for (const d of model.drives) {
    expect(d.motor.scale.x).toBe(0.001)
    expect(d.pcb.position.z).toBe(-0.045)
    expect(new Box3().setFromObject(d.motor).isEmpty()).toBe(false)
  }
  expect(
    model.root.getObjectByName("Actual USB-PD CM4 motherboard CAD"),
  ).toBeDefined()
  model.setInspect(true)
  expect(
    model.root.getObjectByName("Enclosed USB-PD CM4 motherboard bay")!.visible,
  ).toBe(false)
  expect(
    model.drives[1].parts.find(
      (p) => p.data.name === "MGL17 sealed planetary case",
    )!.mesh.visible,
  ).toBe(true)
  expect(model.drives[1].pcb.visible).toBe(true)
  model.setInspect(false)
  expect(
    model.root.getObjectByName("Enclosed USB-PD CM4 motherboard bay")!.visible,
  ).toBe(true)
  expect(TOOL_INTERFACE.boltSquareMm).toBe(40)
  expect(
    model.root.getObjectByName("Wrist camera aimed between the jaw pads"),
  ).toBeDefined()
  expect(
    model.root.getObjectByName("Fixed overview camera aimed at workcell"),
  ).toBeDefined()
})
test("50:1 planetary motion rotates the keyed shaft and hub while the mounting yoke stays fixed", () => {
  const d = createCadDrive(assets, "test", true)
  d.update(0.4)
  expect(d.motorInputAngle).toBeCloseTo(20, 10)
  for (const name of [
    "MGL17 keyed Ø8 output shaft",
    "Machined Ø8 keyed split-clamp hub",
    "Rotating link cheek — gear side",
  ])
    expect(
      d.parts.find((p) => p.data.name === name)!.mesh.rotation.z,
    ).toBeCloseTo(0.4, 10)
  expect(
    d.parts.find((p) => p.data.name === "Fixed front gearbox mounting cheek")!
      .mesh.rotation.z,
  ).toBe(0)
  expect(
    d.parts.some((p) => p.data.name === "150 mm 2020 aluminium link"),
  ).toBe(true)
  const base = createCadDrive(assets, "base", true, "base")
  expect(base.parts.some((p) => p.data.name === "Yaw rotor platform")).toBe(
    true,
  )
  expect(
    base.parts.some((p) => p.data.name === "150 mm 2020 aluminium link"),
  ).toBe(false)
  expect(assets.gearbox.interface.motor_shaft_diameter).toBe(5)
})
test("stop/resume, invalid selections and workspace limits are respected", () => {
  const c = new DesktopPackingSimulation(
    new ManufacturingSimulation({ productLine: "integrated" }),
  )
  c.step(2)
  c.running = false
  const before = c.tool.slice() as typeof c.tool
  c.step(8)
  expect(c.tool).toEqual(before)
  c.selectScenario()
  c.step(2)
  expect(c.elapsed).toBeGreaterThan(2)
  c.reset(7)
  expect(c.queueIndices).toEqual([7])
  expect(() => c.reset(999)).toThrow()
  expect(() => c.step(-1)).toThrow()
  expect(() =>
    solveDesktopArm([0, 0.1, DESKTOP_ARM.upper + DESKTOP_ARM.fore + 0.1]),
  ).toThrow()
})

test("static CAD batching preserves source bounds and triangle counts", () => {
  for (const source of [assets.motor, assets.controller, assets.motherboard]) {
    const batch = cloneCad(source, "render-test")
    source.updateWorldMatrix(true, true)
    batch.updateWorldMatrix(true, true)
    const a = new Box3().setFromObject(source),
      b = new Box3().setFromObject(batch)
    expect(a.min.clone().multiplyScalar(0.001).distanceTo(b.min)).toBeLessThan(
      1e-7,
    )
    expect(a.max.clone().multiplyScalar(0.001).distanceTo(b.max)).toBeLessThan(
      1e-7,
    )
    const count = (root: Group) => {
      let n = 0
      root.traverse((o) => {
        if (o instanceof Mesh)
          n +=
            (o.geometry.index?.count ??
              o.geometry.getAttribute("position").count) / 3
      })
      return n
    }
    expect(count(batch)).toBe(count(source))
  }
})

test("planned 50:1 motion respects joint stops and the conservative motor speed target", () => {
  const c = new DesktopPackingSimulation(
    new ManufacturingSimulation({ productLine: "integrated" }),
  )
  let last = solveDesktopArm(c.toLocal(c.tool)),
    peak = 0,
    lastOpening = c.jawOpening
  for (let i = 0; i < 25000 && !c.complete && !c.fault; i++) {
    c.step(0.05)
    const q = solveDesktopArm(c.toLocal(c.tool))
    for (const axis of ["yaw", "shoulder", "elbow"] as const)
      peak = Math.max(peak, Math.abs(q[axis] - last[axis]) / 0.05)
    expect(q.shoulder).toBeLessThanOrEqual((120 * Math.PI) / 180 + 1e-6)
    expect(q.elbow).toBeGreaterThanOrEqual((-130 * Math.PI) / 180 - 1e-6)
    expect(Math.abs(c.jawOpening - lastOpening) / 0.05).toBeLessThanOrEqual(
      0.0201,
    )
    last = q
    lastOpening = c.jawOpening
  }
  expect(c.fault).toBeNull()
  expect(c.complete).toBe(true)
  expect(peak).toBeLessThan(0.535)
  expect((peak * 50 * 60) / (2 * Math.PI)).toBeLessThan(260)
})
