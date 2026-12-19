import { expect, test } from "bun:test"
import { FLOOR_PLAN } from "lib/layout/floor-plan"
import { isFloorPointFree } from "lib/navigation/is-floor-point-free"

test("SW floor notch and its east-wall clearance are not walkable", () => {
  const clearanceM = 0.25
  const notchX = FLOOR_PLAN.southNotchWidthM
  const notchZ = FLOOR_PLAN.westLengthM

  // Point strictly inside the SW cutout (outside the room)
  expect(
    isFloorPointFree({
      x: notchX - 0.1,
      z: notchZ + 0.1,
      clearanceM,
      tables: [],
    }),
  ).toBe(false)

  // Point east of the SW notch wall, but closer than clearanceM
  expect(
    isFloorPointFree({
      x: notchX + 0.1,
      z: notchZ + 0.1,
      clearanceM,
      tables: [],
    }),
  ).toBe(false)

  // Point north of the SW notch wall, but closer than clearanceM
  expect(
    isFloorPointFree({
      x: notchX - 0.1,
      z: notchZ - 0.1,
      clearanceM,
      tables: [],
    }),
  ).toBe(false)

  // Point safely east of the SW notch wall (>= clearanceM) and north of east south wall
  expect(
    isFloorPointFree({
      x: notchX + clearanceM + 0.05,
      z: notchZ + 0.1,
      clearanceM,
      tables: [],
    }),
  ).toBe(true)

  // Point safely north of the SW notch wall (>= clearanceM)
  expect(
    isFloorPointFree({
      x: notchX - 0.1,
      z: notchZ - clearanceM - 0.05,
      clearanceM,
      tables: [],
    }),
  ).toBe(true)
})
