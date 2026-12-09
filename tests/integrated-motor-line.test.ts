import { expect, test } from "bun:test"
import { getOccupants } from "lib/job/container-slots"
import {
  getUnitInOrder,
  SHIFT_MOTOR_COUNT,
  SHIFT_ORDERS,
} from "lib/job/shopify-orders"
import { OUTBOUND_SPOT } from "lib/layout/station-layout"
import { TPU_INSERT } from "lib/models/tpu-insert"
import { WHITE_MAILER_BOX } from "lib/models/white-mailer-box"
import { ManufacturingSimulation } from "lib/simulation/manufacturing-simulation"
import { BOOKLET } from "lib/world/integrated-benches"
import { Vector3 } from "three"

test("the shift's Shopify orders number the motors in turn, 1 to 3 per box", () => {
  expect(SHIFT_MOTOR_COUNT).toBe(12)
  expect(SHIFT_ORDERS.every((order) => order.motorCount <= 3)).toBe(true)
  // #1043 is the third order, two motors: units 2 and 3.
  expect(getUnitInOrder(2)).toMatchObject({
    orderIndex: 2,
    isFirstInOrder: true,
    isLastInOrder: false,
  })
  expect(getUnitInOrder(3)).toMatchObject({
    orderIndex: 2,
    positionInOrder: 1,
    isLastInOrder: true,
  })
  // #1045 holds three.
  expect(getUnitInOrder(7).order.orderNumber).toBe("#1045")
  expect(getUnitInOrder(7).isLastInOrder).toBe(true)
})

test("the insert and booklet fit the 7 x 4 x 3 in mailer", () => {
  const t = WHITE_MAILER_BOX.boardThicknessM
  const inner = {
    lengthM: WHITE_MAILER_BOX.lengthM - 2 * t,
    widthM: WHITE_MAILER_BOX.widthM - 2 * t,
    heightM: WHITE_MAILER_BOX.heightM - t,
  }
  expect(TPU_INSERT.lengthM).toBeLessThan(inner.lengthM)
  expect(TPU_INSERT.widthM).toBeLessThan(inner.widthM)
  // The closed insert plus the folded booklet stay under the lid.
  expect(2 * TPU_INSERT.halfHeightM + BOOKLET.thicknessM).toBeLessThan(
    inner.heightM,
  )
  expect(BOOKLET.widthM).toBeLessThan(inner.lengthM)
  expect(BOOKLET.lengthM).toBeLessThanOrEqual(inner.widthM + 0.0001)
})

test("the integrated floor: no laser or Amazon carton; inserts at pack-out and on both printers", () => {
  const simulation = new ManufacturingSimulation({ productLine: "integrated" })
  const { world, tableLayout, progress } = simulation.ctx
  expect(progress.unitCount).toBe(SHIFT_MOTOR_COUNT)
  expect(progress.isOneAtATime).toBe(false)
  expect(tableLayout.laser_bench).toBeUndefined()
  expect(world.carton.group.parent).toBeNull()
  const integrated = world.integrated
  if (!integrated) throw new Error("The integrated line has its benches")
  expect(integrated.orderBoxes).toHaveLength(SHIFT_ORDERS.length)
  const onPrinters = integrated.tpuInserts.filter((state) => state.printer)
  expect(onPrinters).toHaveLength(2)
  expect(new Set(onPrinters.map((state) => state.printer?.model))).toEqual(
    new Set(["P2S", "H2S"]),
  )
  for (const [unitIndex, unit] of world.units.entries()) {
    if (unitIndex >= SHIFT_MOTOR_COUNT) continue
    expect(unit.enclosureTray).not.toBeNull()
    expect(unit.enclosureCover).not.toBeNull()
    expect(unit.box).toBe(
      integrated.orderBoxes[getUnitInOrder(unitIndex).orderIndex],
    )
  }
})

test(
  "the whole shift: every order boxed with its insert, motors, booklet and labels, out for FedEx",
  () => {
    const simulation = new ManufacturingSimulation({
      productLine: "integrated",
    })
    simulation.startScenario("run_batch")
    simulation.runUntilIdle({ dtSeconds: 0.05, maxSeconds: 6000 })
    const { world, progress } = simulation.ctx
    expect(progress.isJobComplete).toBe(true)
    const integrated = world.integrated
    if (!integrated) throw new Error("The integrated line has its benches")
    for (const [orderIndex, order] of SHIFT_ORDERS.entries()) {
      const box = integrated.orderBoxes[orderIndex]
      const { insert } = integrated.tpuInserts[orderIndex]
      expect(insert.lower.parent).toBe(box.group)
      expect(insert.upper.parent).toBe(box.group)
      expect(insert.motorCount).toBe(order.motorCount)
      expect(box.lid.rotation.x).toBeCloseTo(0, 5)
      expect(box.group.parent).toBe(integrated.pickupTote.group)
    }
    for (const [unitIndex, unit] of world.units.entries()) {
      if (unitIndex >= SHIFT_MOTOR_COUNT) {
        expect(unit.stage).toBe("raw")
        continue
      }
      const placement = getUnitInOrder(unitIndex)
      const { insert } = integrated.tpuInserts[placement.orderIndex]
      expect(unit.stage).toBe("shipped")
      expect(unit.motor.group.parent).toBe(insert.lower)
      expect(unit.enclosureTray?.parent).toBe(unit.motor.group)
      expect(unit.enclosureCover?.group.parent).toBe(unit.motor.group)
      expect(unit.pcb.group.parent).toBe(unit.motor.group)
      expect(unit.longScrews).toHaveLength(4)
      expect(unit.lidSticker?.parent).toBe(unit.enclosureCover?.group)
      if (placement.isLastInOrder) {
        expect(unit.booklet?.parent).toBe(unit.box.group)
        expect(unit.label?.parent).toBe(unit.box.group)
        expect(unit.shippingLabel?.parent).toBe(unit.box.lid)
      }
    }
    // One box per order in the pickup tote, by the door.
    expect(getOccupants(integrated.pickupTote)).toHaveLength(
      SHIFT_ORDERS.length,
    )
    const toteAt = integrated.pickupTote.group.getWorldPosition(new Vector3())
    expect(
      Math.hypot(toteAt.x - OUTBOUND_SPOT.xM, toteAt.z - OUTBOUND_SPOT.zM),
    ).toBeLessThan(0.05)
    expect(world.isCartonShipped).toBe(true)
  },
  { timeout: 120_000 },
)

test("jumping to ship-ready has every order boxed in the tote", () => {
  const simulation = new ManufacturingSimulation({ productLine: "integrated" })
  simulation.startAt("ship_ready")
  const { world } = simulation.ctx
  expect(getOccupants(world.packingTote)).toHaveLength(SHIFT_ORDERS.length)
  for (const unit of world.units.slice(0, SHIFT_MOTOR_COUNT))
    expect(unit.stage).toBe("packed")
  // No insert is left on a printer.
  expect(world.integrated?.tpuInserts.every((state) => !state.printer)).toBe(
    true,
  )
})
