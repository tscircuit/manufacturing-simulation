import { expect, test } from "bun:test"
import { getHandQuaternion } from "lib/operator/hand-pose"
import { Vector3 } from "three"

test("produces a unit quaternion with local -Y aligned to fingerDirection for collinear hints and non-unit vectors", () => {
  const collinearQuat = getHandQuaternion({
    fingerDirection: new Vector3(0, 0, 1),
    backOfHandHint: new Vector3(0, 0, -1),
  })
  expect(collinearQuat.length()).toBeCloseTo(1, 6)
  const collinearFingers = new Vector3(0, -1, 0).applyQuaternion(collinearQuat)
  expect(collinearFingers.x).toBeCloseTo(0, 6)
  expect(collinearFingers.y).toBeCloseTo(0, 6)
  expect(collinearFingers.z).toBeCloseTo(1, 6)

  const scaledQuat = getHandQuaternion({
    fingerDirection: new Vector3(0, -2.5, 0),
    backOfHandHint: new Vector3(0, 0, -3),
  })
  expect(scaledQuat.length()).toBeCloseTo(1, 6)
  const scaledFingers = new Vector3(0, -1, 0).applyQuaternion(scaledQuat)
  expect(scaledFingers.x).toBeCloseTo(0, 6)
  expect(scaledFingers.y).toBeCloseTo(-1, 6)
  expect(scaledFingers.z).toBeCloseTo(0, 6)
  const backOfHand = new Vector3(0, 0, 1).applyQuaternion(scaledQuat)
  expect(backOfHand.z).toBeCloseTo(-1, 6)
})
