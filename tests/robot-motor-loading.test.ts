import { expect, test } from "bun:test"
import { MotorLoadingSimulation } from "lib/robot-assistance/motor-loading"
import { ManufacturingSimulation } from "lib/simulation/manufacturing-simulation"
import { Vector3 } from "three"

const setup = () =>
  new MotorLoadingSimulation(
    new ManufacturingSimulation({ productLine: "integrated" }),
  )
const run = (s: MotorLoadingSimulation, dt = 0.05) => {
  for (let i = 0; i < 4000 && !s.complete && !s.fault; i++) s.step(dt)
}

test("the loader uses the merged integrated line and its complete motor, order box and TPU insert", () => {
  const s = setup(),
    w = s.lab.ctx.world
  expect(w.productLine).toBe("integrated")
  expect(s.unit).toBe(w.units[0])
  expect(s.box).toBe(w.integrated!.orderBoxes[0])
  expect(s.insert).toBe(w.integrated!.tpuInserts[0].insert)
  expect(s.unit.stage).toBe("tested")
  expect(s.unit.longScrews).toHaveLength(4)
  expect(s.unit.motorCable).not.toBeNull()
  expect(s.unit.enclosureCover).not.toBeNull()
  expect(s.unit.enclosureTray).not.toBeNull()
  expect(s.unit.pcb.group.parent).toBe(s.unit.motor.group)
})

test("one complete motor is loaded without moving a box or acting through the human", () => {
  const s = setup(),
    box = s.box.group.position.clone(),
    operator = s.lab.ctx.operator.position.clone()
  const oldParent = s.unit.pcb.group.parent
  run(s)
  expect(s.fault).toBeNull()
  expect(s.complete).toBe(true)
  expect(s.loaded).toBe(true)
  expect(s.humanSeconds).toBe(0)
  expect(s.unit.motor.group.parent).toBe(s.insert.lower)
  expect(
    s.unit.motor.group.position.distanceTo(s.insert.motorSpots[0].position),
  ).toBeLessThan(1e-9)
  expect(
    s.unit.motor.group.quaternion.angleTo(s.insert.motorSpots[0].quaternion),
  ).toBeLessThan(1e-7)
  expect(s.unit.pcb.group.parent).toBe(oldParent)
  expect(s.box.group.position.equals(box)).toBe(true)
  expect(s.box.lid.rotation.x).toBeLessThan(-1.8)
  expect(s.lab.ctx.operator.position.equals(operator)).toBe(true)
  expect(s.position).toEqual(s.retreat)
  expect(s.held).toBeNull()
  // Loading is complete; it does not falsely claim a closed or shipped order.
  expect(s.unit.stage).toBe("tested")
  expect(s.unit.shippingLabel).toBeNull()
  const cable = s.unit.motorCable!.cable
  expect(
    new Vector3(
      ...(cable.lastPose.slice(0, 3) as [number, number, number]),
    ).distanceTo(cable.startAnchor.getWorldPosition(new Vector3())),
  ).toBeLessThan(1e-8)
  expect(
    new Vector3(
      ...(cable.lastPose.slice(3, 6) as [number, number, number]),
    ).distanceTo(cable.endAnchor.getWorldPosition(new Vector3())),
  ).toBeLessThan(1e-8)
})

test("a closed box, absent cradle or unavailable motor stops before gripping", () => {
  for (const fault of ["box", "insert", "motor"] as const) {
    const s = setup()
    if (fault === "box") s.box.lid.rotation.x = 0
    if (fault === "insert") s.insert.lower.removeFromParent()
    if (fault === "motor") s.unit.motor.group.visible = false
    run(s)
    expect(s.fault).toContain("loading stopped")
    expect(s.loaded).toBe(false)
    expect(s.held).toBeNull()
  }
})

test("stop/resume preserves the held motor and reset returns it to its nest", () => {
  const s = setup()
  while (!s.held) s.step(0.05)
  s.running = false
  const before = s.unit.motor.group.position.clone(),
    time = s.elapsed
  s.step(50)
  expect(s.elapsed).toBe(time)
  expect(s.unit.motor.group.position.equals(before)).toBe(true)
  s.running = true
  run(s)
  expect(s.complete).toBe(true)
  s.reset()
  expect(s.loaded).toBe(false)
  expect(
    s.unit.motor.group
      .getWorldPosition(new Vector3())
      .add(s.gripOffset)
      .distanceTo(new Vector3(...s.sourcePosition)),
  ).toBeLessThan(1e-9)
  run(s)
  expect(s.complete).toBe(true)
})

test("loading duration and outcome are independent of timestep", () => {
  const a = setup(),
    b = setup()
  run(a, 0.02)
  run(b, 0.19)
  expect(a.complete && b.complete).toBe(true)
  expect(Math.abs(a.elapsed - b.elapsed)).toBeLessThan(1e-8)
  expect(
    a.unit.motor.group.position.distanceTo(b.unit.motor.group.position),
  ).toBeLessThan(1e-9)
})
