import { describe, expect, test } from "bun:test"
import { getUnitInOrder } from "lib/job/shopify-orders"
import { smoothstep, tween } from "lib/tasks/coroutines"

describe("coroutines", () => {
  test("smoothstep clamps out-of-range inputs to [0, 1]", () => {
    expect(smoothstep(-0.5)).toBe(0)
    expect(smoothstep(0)).toBe(0)
    expect(smoothstep(0.5)).toBe(0.5)
    expect(smoothstep(1)).toBe(1)
    expect(smoothstep(2)).toBe(1)
  })

  test("tween with non-positive duration completes immediately at progress 1", () => {
    for (const durationSeconds of [0, -0.5, Number.NaN]) {
      const progressValues: number[] = []
      const task = tween({
        durationSeconds,
        onProgress: (progress) => progressValues.push(progress),
      })
      const result = task.next()
      expect(result.done).toBe(true)
      expect(progressValues).toEqual([1])
    }
  })

  test("tween still eases from 0 to 1 for positive durations", () => {
    const progressValues: number[] = []
    const task = tween({
      durationSeconds: 1,
      onProgress: (progress) => progressValues.push(progress),
    })
    expect(task.next().done).toBe(false)
    expect(task.next(0.5).done).toBe(false)
    expect(task.next(0.5).done).toBe(true)
    expect(progressValues).toEqual([0, 0.5, 1])
  })
})

describe("getUnitInOrder", () => {
  test("rejects negative and non-integer unit indices", () => {
    expect(() => getUnitInOrder(-1)).toThrow()
    expect(() => getUnitInOrder(-10)).toThrow()
    expect(() => getUnitInOrder(0.5)).toThrow()
    expect(() => getUnitInOrder(Number.NaN)).toThrow()
  })

  test("maps valid unit indices to their orders", () => {
    expect(getUnitInOrder(0)).toMatchObject({
      orderIndex: 0,
      positionInOrder: 0,
      isFirstInOrder: true,
      isLastInOrder: true,
    })
  })
})
