import { expect, test } from "bun:test"
import { ManufacturingSimulation } from "lib/simulation/manufacturing-simulation"
import { DesktopPackingSimulation } from "lib/desktop-robot/simulation"
import {
  DESKTOP_ARM,
  solveDesktopArm,
  desktopForward,
} from "lib/desktop-robot/kinematics"
import { makeDesktopRobot } from "lib/desktop-robot/model"
import { WORK_TABLE } from "lib/layout/station-layout"
import { WHITE_MAILER_BOX } from "lib/models/white-mailer-box"
import { SHIFT_ORDERS, getUnitInOrder } from "lib/job/shopify-orders"
import { Box3, Group, Vector3 } from "three"
for (const orderIndex of [0, 2, 4])
  test(`desktop loads ${SHIFT_ORDERS[orderIndex].motorCount} motors without moving its base or the human`, () => {
    const lab = new ManufacturingSimulation({ productLine: "integrated" })
    const cell = new DesktopPackingSimulation(lab)
    cell.reset(orderIndex)
    const base = cell.position.slice() as typeof cell.position
    const human = lab.ctx.operator.position.clone()
    const model = makeDesktopRobot(new Group())
    let steps = 0
    while (!cell.complete && !cell.fault && steps++ < 4000) {
      cell.step(0.05)
      model.update(cell)
      const local = cell.toLocal(cell.tool)
      const pose = solveDesktopArm(local)
      const actual = desktopForward(pose)
      expect(
        new Vector3(...actual).distanceTo(new Vector3(...local)),
      ).toBeLessThan(1e-8)
      const hand = model.root.getObjectByName("Quick-change tool flange")!
      model.root.updateWorldMatrix(true, true)
      const up = new Vector3(0, 1, 0).transformDirection(hand.matrixWorld)
      expect(up.y).toBeCloseTo(1, 6)
      expect(
        model.root
          .getObjectByName("Jaw pad TCP")!
          .getWorldPosition(new Vector3())
          .distanceTo(new Vector3(...cell.tool)),
      ).toBeLessThan(1e-8)
      if (cell.held && cell.action?.label.startsWith("Transfer")) {
        const heldUnit = lab.ctx.world.units.find(
          (u) =>
            u.motor.group.parent === lab.ctx.world.root &&
            u.motor.group.visible,
        )!
        const payloadBounds = new Box3().setFromObject(heldUnit.motor.group)
        expect(payloadBounds.min.y).toBeGreaterThanOrEqual(
          WORK_TABLE.topHeightM + WHITE_MAILER_BOX.heightM + 0.025 - 1e-8,
        )
      }
      expect(cell.position).toEqual(base)
    }
    expect(cell.fault).toBeNull()
    expect(cell.complete).toBe(true)
    expect(cell.loaded).toBe(SHIFT_ORDERS[orderIndex].motorCount)
    expect(lab.ctx.operator.position.equals(human)).toBe(true)
    const insert = lab.ctx.world.integrated!.tpuInserts[orderIndex].insert
    const motors = lab.ctx.world.units.filter(
      (u) => u.motor.group.parent === insert.lower,
    )
    expect(motors).toHaveLength(cell.order.motorCount)
    for (const unit of motors) {
      expect(
        getUnitInOrder(lab.ctx.world.units.indexOf(unit)).order.color,
      ).toBe(cell.order.color)
      const seat = insert.motorSpots[motors.indexOf(unit)]
      expect(unit.motor.group.position.distanceTo(seat.position)).toBeLessThan(
        1e-8,
      )
    }
    expect(
      lab.ctx.world.integrated!.orderBoxes[orderIndex].lid.rotation.x,
    ).toBeLessThan(-1)
    expect(
      cell.hud({
        isPaused: false,
        speed: 1,
        cameraMode: "follow",
        isAutoCloseUp: false,
        isSoundOn: false,
      }).statusText,
    ).toContain("human finishing required")
  })
test("desktop stop/resume and reset preserve staged order semantics", () => {
  const cell = new DesktopPackingSimulation(
    new ManufacturingSimulation({ productLine: "integrated" }),
  )
  cell.step(2)
  cell.running = false
  const before = cell.tool.slice() as typeof cell.tool
  cell.step(4)
  expect(cell.tool).toEqual(before)
  cell.selectScenario()
  cell.step(2)
  expect(cell.elapsed).toBeGreaterThan(2)
  cell.reset(2)
  expect(cell.loaded).toBe(0)
  expect(cell.order.motorCount).toBe(2)
  expect(() => cell.reset(999)).toThrow()
  expect(() => cell.step(-1)).toThrow()
  expect(() =>
    solveDesktopArm([0, 0.1, DESKTOP_ARM.upper + DESKTOP_ARM.fore + 0.1]),
  ).toThrow()
})
