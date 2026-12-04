import { describe, expect, test } from "bun:test"
import { plateResponse, PLATE_SIDE_MM, SPACING_MM } from "lib/foam-plates/model"
import { materials } from "lib/nanovna-foam/model"

describe("parallel-plate foam comparison", () => {
  test("full-contact conductance equals the material conductivity times area over thickness", () => {
    const area = (PLATE_SIDE_MM / 1000) ** 2
    for (const id of ["plain", "graphiteA", "graphiteB"] as const)
      for (const mhz of [30, 90, 150]) {
        const point = plateResponse(id, mhz)
        expect(point.conductanceMs).toBeCloseTo(
          (1000 * materials[id].sigma * area) / (SPACING_MM / 1000),
          7,
        )
        const denom = (1 + point.real) ** 2 + point.imag ** 2
        expect(
          (1000 * (1 - point.real ** 2 - point.imag ** 2)) / (50 * denom),
        ).toBeCloseTo(point.conductanceMs, 7)
        expect(point.db).toBeLessThan(0)
      }
  })
  test("the air film adds series capacitive impedance while the electrode spacing stays fixed", () => {
    const mhz = 30,
      gap = 100,
      area = (PLATE_SIDE_MM / 1000) ** 2
    const y = plateResponse("graphiteA", mhz, gap)
    const noGap = plateResponse("graphiteA", mhz)
    const impedance = (p: typeof y) => {
      const denom = (1 - p.real) ** 2 + p.imag ** 2
      return [
        (50 * (1 - p.real ** 2 - p.imag ** 2)) / denom,
        (100 * p.imag) / denom,
      ]
    }
    const [r, x] = impedance(y),
      [r0, x0] = impedance(noGap)
    const foamFraction = 1 - gap / (1000 * SPACING_MM)
    expect(r).toBeCloseTo(foamFraction * r0, 8)
    expect(x).toBeCloseTo(
      foamFraction * x0 -
        (gap * 1e-6) / (2 * Math.PI * 30e6 * 8.8541878128e-12 * area),
      8,
    )
    expect(y.conductanceMs).toBeLessThan(noGap.conductanceMs)
  })
})
