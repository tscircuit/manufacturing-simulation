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

// Geometry checks protect the requested mechanical layout inside the native viewer.
import { makeRobot } from "lib/robot-assistance/robot-model"

test("the robot has four normally positioned wheels and no ground supports", () => {
  const s = setup(),
    model = makeRobot(s.lab.ctx.scene)
  model.update(s)
  expect(model.wheels).toHaveLength(4)
  const contacts = model.wheels.map(({ tire }) => [
    tire.position.x,
    tire.position.y - 0.0625,
    tire.position.z,
  ])
  expect(new Set(contacts.map((p) => p[0])).size).toBe(2)
  expect(new Set(contacts.map((p) => p[2])).size).toBe(2)
  expect(contacts.every((p) => Math.abs(p[1]) < 1e-9)).toBe(true)
  s.step(1)
  model.update(s)
  for (const { tire } of model.wheels) {
    const axle = new Vector3(0, 1, 0).applyQuaternion(tire.quaternion)
    expect(axle.distanceTo(new Vector3(-1, 0, 0))).toBeLessThan(1e-8)
  }
  const names: string[] = []
  model.root.traverse((o) => names.push(o.name))
  expect(
    names.some((n) =>
      /caster|leveling|piston|counterbalance|foot actuator/i.test(n),
    ),
  ).toBe(false)
})

test("the complete arm lowers on the carriage while the rigid tool stays attached", () => {
  const s = setup(),
    model = makeRobot(s.lab.ctx.scene)
  while (s.action?.label !== "Lower to the metal motor body") s.step(0.05)
  model.update(s)
  s.lab.ctx.scene.updateMatrixWorld(true)
  const nodes = [
    model.shoulder,
    model.elbow,
    model.wrist,
    model.tool,
    model.camera,
  ]
  const before = nodes.map((o) => o.getWorldPosition(new Vector3()))
  const toolHeight = s.tool[1]
  const relativeCamera = model.camera.position.clone()
  while (s.action?.kind !== "grip") s.step(0.05)
  model.update(s)
  s.lab.ctx.scene.updateMatrixWorld(true)
  const delta = s.tool[1] - toolHeight
  expect(delta).toBeLessThan(-0.08)
  nodes.forEach((o, i) =>
    expect(
      Math.abs(o.getWorldPosition(new Vector3()).y - before[i].y - delta),
    ).toBeLessThan(1e-8),
  )
  expect(model.camera.position.equals(relativeCamera)).toBe(true)
  expect(model.tool.parent).toBe(model.wrist)
  expect(model.camera.parent).toBe(model.cameraMount)
  expect(
    Math.abs(model.tool.getWorldPosition(new Vector3()).y - s.tool[1]),
  ).toBeLessThan(1e-8)
})

import { Mesh, type Object3D } from "three"
import { OBB } from "three/examples/jsm/math/OBB.js"

/** Oriented mesh envelopes catch intrusion that point-target IK cannot see. */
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

test("hand, camera and connector clear the robot throughout parking and the complete loading motion", () => {
  const s = setup(),
    model = makeRobot(s.lab.ctx.scene)
  const all = [...meshEnvelopes(model.root), ...meshEnvelopes(s.platform.root)]
  const wristMeshes = new Set(
    [...meshEnvelopes(model.wrist), ...meshEnvelopes(model.cameraMount)].map(
      (p) => p.mesh,
    ),
  )
  // The yaw bearing intentionally joins the second arm. All other hand-side
  // parts must clear the mast, carriage, shelf and both arm links.
  const hand = all.filter(
    (p) => wristMeshes.has(p.mesh) && p.mesh.name !== "Wrist yaw bearing",
  )
  const obstacles = all.filter((p) => !wristMeshes.has(p.mesh))
  for (let frame = 0; frame < 2000; frame++) {
    model.update(s)
    model.root.updateWorldMatrix(true, true)
    s.platform.root.updateWorldMatrix(true, true)
    const h = hand.map((p) => ({
      ...p,
      world: p.local.clone().applyMatrix4(p.mesh.matrixWorld),
    }))
    const b = obstacles.map((p) => ({
      ...p,
      world: p.local.clone().applyMatrix4(p.mesh.matrixWorld),
    }))
    const collisions: string[] = []
    for (const hp of h)
      for (const bp of b)
        if (hp.world.intersectsOBB(bp.world, 1e-9))
          collisions.push(`${hp.mesh.name} / ${bp.mesh.name}`)
    expect(
      collisions,
      `Robot intrusion at ${s.action?.label ?? "complete"}, t=${s.elapsed.toFixed(3)}`,
    ).toEqual([])
    if (s.complete) break
    s.step(0.025)
  }
  expect(s.complete).toBe(true)
  s.reset()
  model.update(s)
  model.root.updateWorldMatrix(true, true)
  for (const h of hand)
    for (const b of obstacles)
      expect(
        h.local
          .clone()
          .applyMatrix4(h.mesh.matrixWorld)
          .intersectsOBB(
            b.local.clone().applyMatrix4(b.mesh.matrixWorld),
            1e-9,
          ),
      ).toBe(false)
})

test("the motor is placed on the onboard platform and stays fixed to it while driving", () => {
  const s = new MotorLoadingSimulation(
    new ManufacturingSimulation({ productLine: "integrated" }),
    "carry",
  )
  while (!(s.onPlatform && s.action?.kind === "drive")) s.step(0.025)
  expect(s.platformRetained).toBe(true)
  expect(s.held).toBeNull()
  expect(s.unit.motor.group.parent).toBe(s.platform.seat)
  const local = s.unit.motor.group.position.clone()
  const before = s.unit.motor.group.getWorldPosition(new Vector3()),
    base = new Vector3(...s.position)
  run(s)
  const after = s.unit.motor.group.getWorldPosition(new Vector3())
  const motion = new Vector3(...s.position).sub(base)
  expect(s.complete).toBe(true)
  expect(s.loaded).toBe(false)
  expect(s.onPlatform).toBe(true)
  expect(s.unit.motor.group.position.equals(local)).toBe(true)
  expect(after.clone().sub(before).distanceTo(motion)).toBeLessThan(1e-8)
  expect(motion.length()).toBeGreaterThan(0.54)
  expect(s.humanSeconds).toBe(0)
})

test("platform retention must be confirmed before the loaded robot drives", () => {
  const s = new MotorLoadingSimulation(
    new ManufacturingSimulation({ productLine: "integrated" }),
    "carry",
  )
  s.platform.keepers[0].visible = false
  run(s)
  expect(s.fault).toContain("retention")
  expect(s.action?.kind).toBe("check-retention")
  expect(s.position).toEqual(s.dock)
  s.reset()
  while (!(s.onPlatform && s.action?.kind === "drive")) s.step(0.025)
  s.platformRetained = false
  expect(() => s.step(0.01)).toThrow("Verify platform retention")
})

test("switching transport and box loading resets payload ownership and keeps both tasks usable", () => {
  const s = new MotorLoadingSimulation(
    new ManufacturingSimulation({ productLine: "integrated" }),
    "carry",
  )
  run(s)
  s.selectScenario("packing")
  expect(s.onPlatform).toBe(false)
  expect(s.unit.motor.group.parent).toBe(s.lab.ctx.world.root)
  run(s)
  expect(s.complete && s.loaded).toBe(true)
  expect(s.unit.motor.group.parent).toBe(s.insert.lower)
  s.selectScenario("carry")
  run(s)
  expect(s.complete && s.onPlatform && s.platformRetained).toBe(true)
})

test("the hand clears the carrying shelf and its retaining nest during the transport cycle", () => {
  const s = new MotorLoadingSimulation(
      new ManufacturingSimulation({ productLine: "integrated" }),
      "carry",
    ),
    model = makeRobot(s.lab.ctx.scene)
  const all = [...meshEnvelopes(model.root), ...meshEnvelopes(s.platform.root)]
  const wristMeshes = new Set(
    [...meshEnvelopes(model.wrist), ...meshEnvelopes(model.cameraMount)].map(
      (p) => p.mesh,
    ),
  )
  const hand = all.filter(
    (p) => wristMeshes.has(p.mesh) && p.mesh.name !== "Wrist yaw bearing",
  )
  const obstacles = all.filter((p) => !wristMeshes.has(p.mesh))
  for (let frame = 0; frame < 2500; frame++) {
    model.update(s)
    s.lab.ctx.scene.updateMatrixWorld(true)
    const h = hand.map((p) => ({
      ...p,
      world: p.local.clone().applyMatrix4(p.mesh.matrixWorld),
    }))
    const b = obstacles.map((p) => ({
      ...p,
      world: p.local.clone().applyMatrix4(p.mesh.matrixWorld),
    }))
    const collisions: string[] = []
    for (const hp of h)
      for (const bp of b)
        if (hp.world.intersectsOBB(bp.world, 1e-9))
          collisions.push(`${hp.mesh.name} / ${bp.mesh.name}`)
    expect(
      collisions,
      `Transport intrusion at ${s.action?.label ?? "complete"}, t=${s.elapsed.toFixed(3)}`,
    ).toEqual([])
    if (s.complete) break
    s.step(0.025)
  }
  expect(s.complete).toBe(true)
})
