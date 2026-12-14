import { expect, test } from "bun:test"
import { BLDC_ORDER, BLDC_UNIT_COUNT } from "lib/job/bldc-order"
import { getOccupants } from "lib/job/container-slots"
import { OUTBOUND_SPOT } from "lib/layout/station-layout"
import {
  BLDC_BOARD,
  BLDC_BOARD_PARTS,
  BLDC_ENCODER_PARTS,
} from "lib/models/bldc-board-layout"
import { createBldcControllerPcb } from "lib/models/bldc-controller-pcb"
import { BLDC_CASE } from "lib/models/bldc-enclosure"
import { WHITE_MAILER_BOX } from "lib/models/white-mailer-box"
import { ManufacturingSimulation } from "lib/simulation/manufacturing-simulation"
import { getScenarioRows } from "lib/simulation/scenario-list"
import { Vector3 } from "three"

function getBldcLine() {
  const simulation = new ManufacturingSimulation({ productLine: "bldc" })
  const { bldc } = simulation.ctx.world
  if (!bldc) throw new Error("The BLDC line has its benches")
  return { simulation, bldc }
}

test("the board model is the published 72 x 60 mm board, both faces placed", () => {
  expect(BLDC_BOARD.widthMm).toBe(72)
  expect(BLDC_BOARD.heightMm).toBe(60)
  expect(BLDC_BOARD_PARTS).toHaveLength(256)
  expect(BLDC_BOARD_PARTS.some((part) => part.side === "top")).toBe(true)
  expect(BLDC_BOARD_PARTS.some((part) => part.side === "bottom")).toBe(true)
  expect(BLDC_ENCODER_PARTS).toHaveLength(10)
  // Every part lies on the board.
  for (const part of BLDC_BOARD_PARTS) {
    expect(Math.abs(part.xMm)).toBeLessThan(BLDC_BOARD.widthMm / 2 + 3)
    expect(Math.abs(part.yMm)).toBeLessThan(BLDC_BOARD.heightMm / 2 + 3)
  }
})

test("plugs leave the board the right way: USB-C to the left, motor and encoder to the rear", () => {
  const pcb = createBldcControllerPcb()
  pcb.group.updateMatrixWorld(true)
  const outOf = (port: (typeof pcb)["dataPort"]) =>
    new Vector3(0, 1, 0).transformDirection(port.matrixWorld)
  for (const port of [pcb.dataPort, pcb.powerPort]) {
    expect(outOf(port).x).toBeCloseTo(-1, 5)
    expect(port.position.x).toBeLessThan(-0.03)
  }
  expect(pcb.motorSockets).toHaveLength(3)
  for (const port of [...pcb.motorSockets, pcb.encoderHeader])
    expect(outOf(port).z).toBeCloseTo(-1, 5)
  // PWR is the front socket, DATA the one behind it.
  expect(pcb.powerPort.position.z).toBeGreaterThan(pcb.dataPort.position.z)
})

test("the closed case with its knob fits the stand-in mailer", () => {
  const t = WHITE_MAILER_BOX.boardThicknessM
  expect(BLDC_CASE.widthM + 2 * BLDC_CASE.flangeReachM).toBeLessThan(
    WHITE_MAILER_BOX.lengthM - 2 * t,
  )
  expect(BLDC_CASE.depthM).toBeLessThan(WHITE_MAILER_BOX.widthM - 2 * t)
  expect(BLDC_CASE.knobBottomYM + BLDC_CASE.knobHeightM).toBeLessThan(
    WHITE_MAILER_BOX.heightM - 2 * t - WHITE_MAILER_BOX.lidFoamThicknessM,
  )
})

test("the BLDC floor: four benches, the order's two panels, no kit fixtures, printers or carton", () => {
  const { simulation, bldc } = getBldcLine()
  const { world, tableLayout, progress } = simulation.ctx
  expect(BLDC_UNIT_COUNT).toBe(BLDC_ORDER.panelsAssembled)
  expect(progress.unitCount).toBe(BLDC_UNIT_COUNT)
  expect(Object.keys(tableLayout).sort()).toEqual([
    "assembly_bench",
    "pack_out_bench",
    "qc_bench",
    "ship_ready_bench",
  ])
  // The trays stand in for the kit's foam stand and racks.
  expect(world.motorFoamStand).toBe(bldc.panelTray)
  expect(world.finishedRack).toBe(bldc.finishedTray)
  expect(world.readyRack).toBe(bldc.passedTray)
  expect(getOccupants(bldc.panelTray)).toEqual([0, 1])
  expect(bldc.unitParts).toHaveLength(BLDC_UNIT_COUNT)
  for (const parts of bldc.unitParts) {
    expect(parts.panel.group.parent).toBe(bldc.panelTray.group)
    expect(parts.caps).toHaveLength(5)
  }
  // The kit's motors, spacers and jig are not on this bench; its screwdriver is.
  expect(world.spacerBasket.parent).not.toBe(world.tables.assembly_bench)
  expect(world.units[0].motor.group.parent?.parent).not.toBe(
    world.tables.assembly_bench,
  )
  expect(world.screwdriver.group.parent).toBe(world.tables.assembly_bench)
  expect(world.carton.group.parent).toBeNull()
  expect(world.uvLaser).toBeNull()
  expect(world.thermalPrinter).toBeNull()
  // Only the line and its four benches are offered: nothing to fetch from printers.
  const rows = getScenarioRows(
    { runningScenarioId: null, stoppedScenarioIds: [] },
    simulation.ctx,
  )
  expect(rows.map((row) => row.scenarioId)).toEqual([
    "run_batch",
    "bench_assembly",
    "bench_qc",
    "bench_pack_out",
    "bench_ship_ready",
  ])
  // The job can't grow past the panels that came assembled.
  simulation.setJobUnitCount(25)
  expect(simulation.jobUnitCount).toBe(BLDC_UNIT_COUNT)
})

test(
  "the whole order: both panels become tested, boxed controllers at the door",
  () => {
    const { simulation } = getBldcLine()
    simulation.startScenario("run_batch")
    simulation.runUntilIdle({ dtSeconds: 0.05, maxSeconds: 3000 })
    const { world, progress } = simulation.ctx
    const { bldc } = world
    if (!bldc) throw new Error("The BLDC line has its benches")
    expect(progress.isJobComplete).toBe(true)
    expect(world.isCartonShipped).toBe(true)
    for (const [unitIndex, unit] of world.units.entries()) {
      if (unitIndex >= BLDC_UNIT_COUNT) {
        expect(unit.stage).toBe("raw")
        continue
      }
      const parts = bldc.unitParts[unitIndex]
      const base = parts.base.group
      expect(unit.stage).toBe("shipped")
      expect(unit.box).toBe(parts.box)
      // The board on the base under four screws; the lid closed over it.
      expect(parts.panel.board.group.parent).toBe(base)
      expect(parts.boardScrews).toHaveLength(4)
      expect(parts.lid.group.parent).toBe(base)
      expect(parts.lid.group.position.length()).toBeCloseTo(0, 6)
      expect(parts.caseScrews).toHaveLength(4)
      for (const screw of [...parts.boardScrews, ...parts.caseScrews])
        expect(screw.parent).toBe(base)
      // Screen, door, its two screws and the five caps in the lid; knob on its shaft.
      expect(parts.oled.group.parent).toBe(parts.lid.group)
      expect(parts.door.parent).toBe(parts.lid.group)
      expect(parts.doorScrews).toHaveLength(2)
      for (const cap of parts.caps) expect(cap.parent).toBe(parts.lid.group)
      expect(parts.knob.parent).toBe(base)
      expect(parts.knob.rotation.y).toBeCloseTo(0, 6)
      // The panel is used up: rails in the scrap box, encoder board set aside.
      expect(parts.panel.group.parent).toBeNull()
      expect(parts.panel.leftWaste.parent).toBe(bldc.scrapBox)
      expect(parts.panel.rightWaste.parent).toBe(bldc.scrapBox)
      expect(parts.panel.encoderBoard.group.parent).toBe(
        world.tables.assembly_bench,
      )
      // Boxed with a cable, lid shut, in the outbound tote.
      expect(base.parent).toBe(parts.box.group)
      expect(parts.usbCable.parent).toBe(parts.box.group)
      expect(parts.box.lid.rotation.x).toBeCloseTo(0, 5)
      expect(parts.box.group.parent).toBe(bldc.outboundTote.group)
    }
    expect(bldc.scrap).toHaveLength(2 * BLDC_UNIT_COUNT)
    // The test bench is left as it was found: every plug back at rest, switch off.
    for (const plug of [
      world.qcDataCable.plug,
      world.qcPowerCable.plug,
      bldc.encoderCable.plug,
      ...bldc.motorLeads.map((lead) => lead.plug),
    ])
      expect(plug.group.parent).toBe(world.tables.qc_bench)
    expect(world.laptop.displayState).toBe("idle")
    // The outbound tote, by the door.
    expect(getOccupants(bldc.outboundTote)).toHaveLength(BLDC_UNIT_COUNT)
    const toteAt = bldc.outboundTote.group.getWorldPosition(new Vector3())
    expect(
      Math.hypot(toteAt.x - OUTBOUND_SPOT.xM, toteAt.z - OUTBOUND_SPOT.zM),
    ).toBeLessThan(0.05)
    // Every step was timed once per controller; the three carries once each.
    for (const row of simulation.ctx.jobPlan.rows) {
      if (row.isPerUnit)
        expect(progress.rowCompletedCounts[row.rowIndex]).toBe(BLDC_UNIT_COUNT)
      else if (row.runCount === 1)
        expect(progress.rowCompletedCounts[row.rowIndex]).toBe(1)
    }
  },
  { timeout: 60_000 },
)

test(
  "the line can start at any bench with the earlier work already done",
  () => {
    for (const startId of ["qc", "pack_out", "ship_ready"] as const) {
      const { simulation } = getBldcLine()
      simulation.startAt(startId)
      const { world } = simulation.ctx
      const { bldc } = world
      if (!bldc) throw new Error("The BLDC line has its benches")
      // Built instantly: the same closed case the animated steps leave.
      for (const parts of bldc.unitParts) {
        expect(parts.lid.group.parent).toBe(parts.base.group)
        expect(parts.panel.board.group.parent).toBe(parts.base.group)
        expect(parts.caseScrews).toHaveLength(4)
      }
      simulation.startScenario("run_batch")
      simulation.runUntilIdle({ dtSeconds: 0.05, maxSeconds: 3000 })
      expect(simulation.ctx.progress.isJobComplete).toBe(true)
      expect(getOccupants(bldc.outboundTote)).toHaveLength(BLDC_UNIT_COUNT)
    }
  },
  { timeout: 60_000 },
)
