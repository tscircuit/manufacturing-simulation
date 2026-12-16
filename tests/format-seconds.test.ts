import { expect, test } from "bun:test"
import { formatSeconds } from "lib/job/bench-work"

test("rounds to tenths before splitting minutes and seconds", () => {
  expect(formatSeconds(59.97)).toBe("1:00.0")
  expect(formatSeconds(69.97)).toBe("1:10.0")
  expect(formatSeconds(119.96)).toBe("2:00.0")
})

test("keeps the second form below a minute and pads the remainder", () => {
  expect(formatSeconds(5.5)).toBe("5.5 s")
  expect(formatSeconds(59.94)).toBe("59.9 s")
  expect(formatSeconds(65)).toBe("1:05.0")
})
