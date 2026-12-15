import { expect, test } from "bun:test"
import { formatSeconds } from "lib/job/bench-work"

test("formatSeconds rounds to tenths before splitting minutes and seconds", () => {
  // Values that round up across a 10 s or 60 s boundary.
  expect(formatSeconds(59.97)).toBe("1:00.0")
  expect(formatSeconds(69.97)).toBe("1:10.0")
  expect(formatSeconds(119.96)).toBe("2:00.0")
  expect(formatSeconds(9.97)).toBe("10.0 s")
  expect(formatSeconds(599.97)).toBe("10:00.0")
})

test("formatSeconds keeps the existing output for values that do not carry", () => {
  expect(formatSeconds(0)).toBe("0.0 s")
  expect(formatSeconds(42.34)).toBe("42.3 s")
  expect(formatSeconds(59.9)).toBe("59.9 s")
  expect(formatSeconds(60)).toBe("1:00.0")
  expect(formatSeconds(65.44)).toBe("1:05.4")
  expect(formatSeconds(599.94)).toBe("9:59.9")
  expect(formatSeconds(3661.24)).toBe("61:01.2")
})
