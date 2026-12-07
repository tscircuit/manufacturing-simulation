import { expect, test } from "bun:test"
import { materials, reflectedPower, sweep } from "../lib/nanovna-foam/model"

test("shorted lossless lines reflect all power at any electrical length", () => {
  for (const thickness of [0, 28, 1000])
    expect(reflectedPower(75, thickness, 1, 0)).toBe(1)
  expect(sweep("metal", 28)).toEqual(sweep("short", 28))
  expect(sweep("open", 28)[0]).toBe(0)
  expect(sweep("load", 28)[0]).toBe(-Infinity)
})

test("short-backed lossy material agrees with an independently evaluated transmission line", () => {
  // 100 MHz, 50 mm, epsilonR = 4, sigma = 0.1 S/m.
  expect(reflectedPower(100, 50, 4, 0.1)).toBeCloseTo(0.9723140492311423, 10)
  for (const material of Object.values(materials)) {
    for (const mhz of [30, 90, 150]) {
      const p = reflectedPower(mhz, 28, material.epsilonR, material.sigma)
      expect(p).toBeGreaterThanOrEqual(0)
      expect(p).toBeLessThan(1)
    }
  }
})
