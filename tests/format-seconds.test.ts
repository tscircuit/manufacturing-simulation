import { expect, test } from "bun:test"
import { formatSeconds } from "lib/job/bench-work"

test("formatSeconds rounds before splitting minutes and seconds", () => {
  const seconds = [12.34, 125.3, 9.97, 59.97, 69.97, 119.96]
  expect(seconds.map(formatSeconds)).toEqual([
    "12.3 s",
    "2:05.3",
    "10.0 s",
    "1:00.0",
    "1:10.0",
    "2:00.0",
  ])
})
