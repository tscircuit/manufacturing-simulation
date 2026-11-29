import { expect, test } from "bun:test"
import { Group, Mesh, Object3D, TubeGeometry, Vector3 } from "three"
import { createSurveyCoax } from "lib/field-survey/rf-equipment"
import {
  antennaSite,
  bands,
  cartSite,
  duration,
  motorSite,
  packStart,
  returnStart,
  sampleSurvey,
  swapStart,
  upperStart,
} from "lib/field-survey/plan"

test("seeking straight to a sweep deploys both kits 3 m apart and reproduces both polarizations", () => {
  expect(motorSite.distanceTo(antennaSite)).toBeCloseTo(3)
  for (const [start, length, on, spinning] of [
    [39, 6, false, false],
    [45, 6, true, false],
    [51, 8, true, true],
    [upperStart, 6, false, false],
    [upperStart + 6, 6, true, false],
    [upperStart + 12, 8, true, true],
  ] as const) {
    const horizontal = sampleSurvey(start + 1)
    const vertical = sampleSurvey(start + length - 1)
    expect(horizontal.cart.distanceTo(cartSite)).toBeCloseTo(0)
    expect(horizontal.tableOpen).toBe(1)
    expect(horizontal.antennaOpen).toBe(1)
    expect(horizontal.scanning).toBe(true)
    expect(horizontal.band).toBe(start < swapStart ? bands.lower : bands.upper)
    expect(horizontal.rfConnected).toBe(true)
    expect(vertical.rfConnected).toBe(true)
    expect(horizontal.motorOn).toBe(on)
    expect(horizontal.spinning).toBe(spinning)
    expect(horizontal.vertical).toBe(0)
    expect(vertical.vertical).toBe(1)
  }
})

test("both kits travel on the cart, deploy in sequence, and stow before the return", () => {
  const outgoing = sampleSurvey(12)
  const firstKit = sampleSurvey(30)
  const collectingTripod = sampleSurvey(packStart + 6)
  const inbound = sampleSurvey(returnStart + 9)
  expect(outgoing.pushing).toBe(true)
  expect(outgoing.tableTravel).toBe(0)
  expect(outgoing.antennaTravel).toBe(0)
  expect(firstKit.tableOpen).toBe(1)
  expect(firstKit.antennaTravel).toBe(0)
  expect(collectingTripod.carrying).toBe(true)
  expect(collectingTripod.tableOpen).toBe(1)
  expect(collectingTripod.antennaOpen).toBe(0)
  expect(inbound.pushing).toBe(true)
  expect(inbound.tableTravel).toBe(0)
  expect(inbound.antennaTravel).toBe(0)
  expect(
    sampleSurvey(duration).cart.distanceTo(sampleSurvey(0).cart),
  ).toBeCloseTo(0)
  expect(sampleSurvey(duration).walking).toBe(false)
})

test("the RF feed unrolls after the tripod opens and is coiled again before transport", () => {
  expect(sampleSurvey(12).coaxPaidOut).toBe(0)
  expect(sampleSurvey(36).rfConnected).toBe(false)
  const laying = sampleSurvey(37.5)
  expect(laying.antennaOpen).toBe(1)
  expect(laying.coaxPaidOut).toBeGreaterThan(0)
  expect(laying.coaxPaidOut).toBeLessThan(1)
  expect(sampleSurvey(packStart + 1.5).coaxPaidOut).toBeCloseTo(
    laying.coaxPaidOut,
  )
  expect(sampleSurvey(returnStart).coaxPaidOut).toBe(0)
})

test("the controller powers down and data collection pauses while the antenna end is open", () => {
  const change = sampleSurvey((swapStart + upperStart) / 2)
  expect(change.rfConnected).toBe(false)
  expect(change.coaxPaidOut).toBe(1)
  expect(change.scanning).toBe(false)
  expect(change.motorOn).toBe(false)
  expect(sampleSurvey(upperStart).rfConnected).toBe(true)
  expect(sampleSurvey(upperStart).mode).toBe("Ambient")
  expect(sampleSurvey(upperStart).band.range).toBe("2.5–5 GHz")
})

test("coax stays seated at both ports in H and V and routes behind the measurement line", () => {
  const antenna = new Group()
  antenna.position.copy(antennaSite).y = 1.18
  const feed = new Object3D()
  feed.position.x = -0.151
  antenna.add(feed)
  const rfInput = new Object3D()
  rfInput.position.copy(cartSite).add(new Vector3(-0.443, 0.846, 0.04))
  const coax = createSurveyCoax(feed, rfInput)
  const tube = coax.group.getObjectByName(
    "RF coax jacket",
  ) as Mesh<TubeGeometry>
  const sma = coax.group.getObjectByName("SMA-male cable plug")!
  for (const polar of [0, -Math.PI / 2]) {
    antenna.rotation.x = polar
    coax.update(1, true)
    const curve = tube.geometry.parameters.path
    expect(
      curve
        .getPointAt(0)
        .distanceTo(feed.localToWorld(new Vector3(-0.065, 0, 0))),
    ).toBeLessThan(1e-6)
    expect(
      curve
        .getPointAt(1)
        .distanceTo(sma.localToWorld(new Vector3(-0.037, 0, 0))),
    ).toBeLessThan(1e-6)
    expect(
      sma.getWorldPosition(new Vector3()).distanceTo(rfInput.position),
    ).toBeLessThan(1e-6)
    const points = curve.getSpacedPoints(160)
    expect(Math.min(...points.map((p) => p.y))).toBeGreaterThan(0.0235)
    expect(Math.max(...points.map((p) => p.x))).toBeLessThan(antennaSite.x)
  }
  coax.update(0, false)
  expect(coax.group.visible).toBe(false)
  expect(feed.getObjectByName("N-male cable plug")!.visible).toBe(false)
})
