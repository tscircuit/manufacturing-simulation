import { expect, test } from "bun:test"
import { stageFromHash, stages } from "lib/office-bench/plan"

test("stage links reproduce the intended motor and USB wiring for each measurement", () => {
  const expected = [
    ["layout", "unplugged", "Off"],
    ["power", "meter", "PD check"],
    ["background", "unplugged", "Off"],
    ["idle", "direct", "Idle"],
    ["hold", "direct", "Holding"],
    ["motion", "direct", "Moving"],
    ["record", "unplugged", "Off"],
  ] as const
  expect(stages.map(({ id }) => id)).toEqual(expected.map(([id]) => id))
  for (const [id, wiring, motor] of expected) {
    expect(stageFromHash("#" + id)).toMatchObject({ id, wiring, motor })
  }
  expect(stageFromHash("")).toBe(stages[0])
  expect(stageFromHash("#unknown")).toBe(stages[0])
})
