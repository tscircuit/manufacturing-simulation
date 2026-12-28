import { expect, test } from "bun:test"
import { formatSeconds } from "lib/job/bench-work"

test("formatSeconds keeps sub-minute values under a minute after rounding", () => {
  expect(formatSeconds(0)).toBe("0.0 s")
  expect(formatSeconds(0.04)).toBe("0.0 s")
  expect(formatSeconds(12.34)).toBe("12.3 s")
  expect(formatSeconds(59.96)).toBe("1:00.0")
})

test("formatSeconds pads the seconds and carries rounding into minutes", () => {
  expect(formatSeconds(60)).toBe("1:00.0")
  expect(formatSeconds(61.5)).toBe("1:01.5")
  expect(formatSeconds(69.96)).toBe("1:10.0")
  expect(formatSeconds(119.96)).toBe("2:00.0")
  expect(formatSeconds(125.04)).toBe("2:05.0")
  expect(formatSeconds(599.99)).toBe("10:00.0")
})
