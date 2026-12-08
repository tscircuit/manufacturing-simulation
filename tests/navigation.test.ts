import { expect, test } from "bun:test"
import { getStationStandPose } from "lib/layout/get-station-stand-pose"
import { STATIONS, TABLE_PLACEMENTS } from "lib/layout/station-layout"
import { findPath, hasLineOfSight } from "lib/navigation/find-path"
import { isFloorPointFree } from "lib/navigation/is-floor-point-free"
import {
  createNavGrid,
  findNearestOpenCell,
  type NavGrid,
} from "lib/navigation/nav-grid"

const navGrid = createNavGrid({ cellSizeM: 0.1, clearanceM: 0.27 })

test("tables, walls and the washroom are not walkable", () => {
  for (const table of Object.values(TABLE_PLACEMENTS)) {
    expect(
      isFloorPointFree({
        x: table.centerXM,
        z: table.centerZM,
        clearanceM: 0.25,
      }),
    ).toBe(false)
  }
  expect(isFloorPointFree({ x: -0.1, z: 3, clearanceM: 0.25 })).toBe(false)
  expect(isFloorPointFree({ x: 5.3, z: 2.6, clearanceM: 0.25 })).toBe(false)
  expect(isFloorPointFree({ x: 2.8, z: 3, clearanceM: 0.25 })).toBe(true)
})

test("every station is reachable", () => {
  for (const station of Object.values(STATIONS)) {
    const pose = getStationStandPose(station)
    expect(isFloorPointFree({ x: pose.x, z: pose.z, clearanceM: 0.25 })).toBe(
      true,
    )
  }
})

test("paths between benches never cut through an obstacle", () => {
  for (const [fromStation, toStation] of [
    [STATIONS.assembly, STATIONS.shipReady],
    [STATIONS.h2s, STATIONS.assembly],
  ]) {
    const from = getStationStandPose(fromStation)
    const to = getStationStandPose(toStation)
    const path = findPath(
      { from: { x: from.x, z: from.z }, to: { x: to.x, z: to.z } },
      navGrid,
    )
    expect(path.at(-1)).toEqual({ x: to.x, z: to.z })
    let previous = { x: from.x, z: from.z }
    for (const waypoint of path) {
      expect(hasLineOfSight({ from: previous, to: waypoint })).toBe(true)
      previous = waypoint
    }
  }
})

test("findPath returns an empty path when a barrier completely separates start and goal", () => {
  const wallTables = [1.0, 2.5, 4.0, 5.5].map((centerXM, index) => ({
    centerXM,
    centerZM: 3.0,
    ccwYawRadians: 0,
    label: `Barrier ${index}`,
    lineOrder: index,
  }))
  const splitGrid = createNavGrid({
    cellSizeM: 0.1,
    clearanceM: 0.27,
    tables: wallTables,
  })
  const path = findPath(
    { from: { x: 2.0, z: 1.5 }, to: { x: 2.0, z: 4.5 } },
    splitGrid,
  )
  expect(path).toEqual([])
})

test("findNearestOpenCell picks the closest Euclidean open cell instead of an earlier diagonal corner", () => {
  const blockedCells = new Uint8Array(5 * 5).fill(1)
  // Diagonal corner (-1, -1) from (2, 2) has squared distance 2;
  // cardinal neighbor (2, 3) has squared distance 1.
  blockedCells[1 * 5 + 1] = 0
  blockedCells[3 * 5 + 2] = 0
  const syntheticGrid: NavGrid = {
    cellSizeM: 0.1,
    columnCount: 5,
    rowCount: 5,
    blockedCells,
    tables: [],
  }
  expect(findNearestOpenCell({ column: 2, row: 2 }, syntheticGrid)).toEqual({
    column: 2,
    row: 3,
  })
})
