import { expect, test } from "bun:test"
import { getOccupants } from "lib/job/container-slots"
import {
  getUnitInOrder,
  SHIFT_MOTOR_COUNT,
  SHIFT_ORDERS,
} from "lib/job/shopify-orders"
import { getStationStandPose } from "lib/layout/get-station-stand-pose"
import { OUTBOUND_SPOT, STATIONS } from "lib/layout/station-layout"
import { TPU_INSERT } from "lib/models/tpu-insert"
import { WHITE_MAILER_BOX } from "lib/models/white-mailer-box"
import { ManufacturingSimulation } from "lib/simulation/manufacturing-simulation"
import { getScenarioRows } from "lib/simulation/scenario-list"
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

test("the integrated floor: no laser or Amazon carton; TPU on the P1S, enclosures on the P2S and H2S, manuals in the booklet printer", () => {
  const simulation = new ManufacturingSimulation({ productLine: "integrated" })
  const { world, tableLayout, progress } = simulation.ctx
  expect(progress.unitCount).toBe(SHIFT_MOTOR_COUNT)
  expect(progress.isOneAtATime).toBe(false)
  expect(tableLayout.laser_bench).toBeUndefined()
  expect(world.carton.group.parent).toBeNull()
  const integrated = world.integrated
  if (!integrated) throw new Error("The integrated line has its benches")
  expect(integrated.orderBoxes).toHaveLength(SHIFT_ORDERS.length)
  // The P1S prints TPU; the P2S and H2S print enclosures; the booklet printer the manuals.
  const onPrinters = integrated.tpuInserts.filter((state) => state.printer)
  expect(onPrinters).toHaveLength(1)
  expect(onPrinters[0].printer).toBe(integrated.tpuPrinter)
  expect(integrated.tpuPrinter.model).toBe("P1S")
  expect(integrated.tpuPrinter.group.parent).toBe(world.tables.tpu_bench)
  expect(integrated.enclosuresOnPlates.length).toBeGreaterThan(0)
  expect(
    new Set(integrated.enclosuresOnPlates.map((item) => item.printer.model)),
  ).toEqual(new Set(["P2S", "H2S"]))
  expect(integrated.bookletsToFinish.length).toBeGreaterThan(0)
  expect(
    integrated.booklets.length + integrated.bookletsToFinish.length,
  ).toBeGreaterThanOrEqual(SHIFT_ORDERS.length)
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
  // No insert, enclosure or manual is left at a printer.
  expect(world.integrated?.tpuInserts.every((state) => !state.printer)).toBe(
    true,
  )
  expect(world.integrated?.enclosuresOnPlates).toHaveLength(0)
  expect(world.integrated?.bookletsToFinish).toHaveLength(0)
  for (const unit of world.units.slice(0, SHIFT_MOTOR_COUNT))
    if (getUnitInOrder(world.units.indexOf(unit)).isLastInOrder)
      expect(unit.booklet?.parent).toBe(unit.box.group)
})

test(
  "mid-assembly, Fetch TPU inserts runs now; Run the line carries the shift on and still ships every order",
  () => {
    const simulation = new ManufacturingSimulation({
      productLine: "integrated",
    })
    const { ctx } = simulation
    const integrated = ctx.world.integrated
    if (!integrated) throw new Error("The integrated line has its benches")
    simulation.startScenario("run_batch")
    for (
      let elapsedSeconds = 0;
      !ctx.progress.isOperatorBusy && elapsedSeconds < 300;
      elapsedSeconds += 0.05
    )
      simulation.step(0.05)
    simulation.step(3)
    simulation.startScenario("collect_tpu")
    expect(simulation.heldWorkLabels).toHaveLength(1)
    for (
      let elapsedSeconds = 0;
      integrated.tpuInserts.some((state) => state.printer) &&
      elapsedSeconds < 300;
      elapsedSeconds += 0.05
    )
      simulation.step(0.05)
    expect(integrated.tpuInserts.every((state) => !state.printer)).toBe(true)
    simulation.runUntilIdle({ dtSeconds: 0.05, maxSeconds: 300 })
    expect(simulation.stoppedScenarioIds).toEqual(["run_batch"])
    simulation.startScenario("run_batch")
    simulation.runUntilIdle({ dtSeconds: 0.05, maxSeconds: 6000 })
    expect(simulation.heldWorkLabels).toHaveLength(0)
    expect(ctx.progress.isJobComplete).toBe(true)
    expect(getOccupants(integrated.pickupTote)).toHaveLength(
      SHIFT_ORDERS.length,
    )
  },
  { timeout: 120_000 },
)

test("in game mode the P1S bench collects the TPU insert, and the menu lists each job with what's waiting", () => {
  const simulation = new ManufacturingSimulation({ productLine: "integrated" })
  simulation.setMode("game")
  const { ctx } = simulation
  const pose = getStationStandPose(STATIONS.p1s, ctx.tableLayout)
  ctx.operator.position.set(pose.x, 0, pose.z)
  ctx.operator.ccwYawRadians = pose.ccwYawRadians
  expect(simulation.getGameActions().benchAction?.label).toContain("TPU")
  const rows = getScenarioRows(
    { runningScenarioId: null, stoppedScenarioIds: [] },
    ctx,
  )
  expect(rows.map((row) => row.scenarioId)).toEqual([
    "run_batch",
    "bench_assembly",
    "bench_qc",
    "bench_pack_out",
    "bench_ship_ready",
    "collect_enclosures",
    "collect_tpu",
    "collect_booklets",
    "collect_labels",
  ])
  expect(rows.find((row) => row.scenarioId === "collect_tpu")?.detail).toBe(
    "1 insert on the P1S",
  )
  expect(rows.find((row) => row.scenarioId === "bench_assembly")?.detail).toBe(
    "12 motors waiting",
  )
  // Nothing printed on the label printer yet: that one waits.
  expect(rows.find((row) => row.scenarioId === "collect_labels")?.state).toBe(
    "blocked",
  )
})

test(
  "a bench scenario with nothing waiting starts over with the batch ready there, and the operator gets on with it",
  () => {
    const simulation = new ManufacturingSimulation({
      productLine: "integrated",
    })
    const { ctx } = simulation
    simulation.startScenario("bench_qc")
    expect(simulation.runningScenarioId).toBe("bench_qc")
    expect(
      ctx.world.units
        .slice(0, SHIFT_MOTOR_COUNT)
        .every((unit) => unit.stage === "assembled"),
    ).toBe(true)
    for (
      let elapsedSeconds = 0;
      ctx.world.units[0].stage !== "tested" && elapsedSeconds < 600;
      elapsedSeconds += 0.05
    )
      simulation.step(0.05)
    expect(ctx.world.units[0].stage).toBe("tested")
  },
  { timeout: 120_000 },
)

test(
  "Stop leaves assembly where it is; another scenario runs; Carry on finishes the same motor",
  () => {
    const simulation = new ManufacturingSimulation({
      productLine: "integrated",
    })
    const { ctx } = simulation
    const { world } = ctx
    simulation.startScenario("bench_assembly")
    for (
      let elapsedSeconds = 0;
      world.units[0].nextStepIndex < 4 && elapsedSeconds < 600;
      elapsedSeconds += 0.05
    )
      simulation.step(0.05)
    simulation.step(0.5)
    expect(world.units[0].nextStepIndex).toBeGreaterThanOrEqual(4)
    simulation.stopScenario()
    expect(simulation.isTaskRunning).toBe(false)
    expect(simulation.stoppedScenarioIds).toEqual(["bench_assembly"])
    const unit = world.units[0]
    expect(unit.stage).toBe("raw")
    simulation.startScenario("collect_tpu")
    simulation.runUntilIdle({ dtSeconds: 0.05, maxSeconds: 300 })
    expect(world.integrated?.tpuInserts.every((state) => !state.printer)).toBe(
      true,
    )
    // Still exactly where it stopped.
    expect(unit.stage).toBe("raw")
    expect(simulation.stoppedScenarioIds).toEqual(["bench_assembly"])
    simulation.startScenario("bench_assembly")
    expect(simulation.runningScenarioId).toBe("bench_assembly")
    for (
      let elapsedSeconds = 0;
      unit.stage === "raw" && elapsedSeconds < 300;
      elapsedSeconds += 0.05
    )
      simulation.step(0.05)
    expect(unit.stage).toBe("assembled")
    expect(
      unit.longScrews.every((screw) => screw.parent === unit.motor.group),
    ).toBe(true)
  },
  { timeout: 120_000 },
)
