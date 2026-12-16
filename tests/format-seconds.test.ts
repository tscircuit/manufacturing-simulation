import { expect, test } from "bun:test"
import { formatSeconds } from "lib/job/bench-work"

test("rounds to tenths before splitting minutes and seconds", () => {
  expect(formatSeconds(59.97)).toBe("1:00.0")
  expect(formatSeconds(69.97)).toBe("1:10.0")
  expect(formatSeconds(119.96)).toBe("2:00.0")
})
