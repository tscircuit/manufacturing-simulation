import type { OperatorHand } from "lib/operator/create-operator"
import { PINCH_POINT_IN_HAND } from "lib/operator/operator-body"
import { Matrix4, Quaternion, Vector3 } from "three"

/** World position of a hand's pinch point. */
export function getPinchWorldPosition(hand: OperatorHand): Vector3 {
  hand.hand.updateWorldMatrix(true, false)
  return hand.hand.localToWorld(PINCH_POINT_IN_HAND.clone())
}

/**
 * Orientation for a hand whose fingers point along `fingerDirection` (the
 * hand's local -Y) with the back of the hand toward `backOfHandHint`.
 */
export function getHandQuaternion(params: {
  fingerDirection: Vector3
  backOfHandHint: Vector3
}): Quaternion {
  const yAxis = params.fingerDirection.clone().negate()
  if (yAxis.lengthSq() > 1e-12) {
    yAxis.normalize()
  } else {
    yAxis.set(0, -1, 0)
  }
  const xAxis = yAxis.clone().cross(params.backOfHandHint)
  if (xAxis.lengthSq() <= 1e-12) {
    const fallbackAxis =
      Math.abs(yAxis.y) < 0.9 ? new Vector3(0, 1, 0) : new Vector3(1, 0, 0)
    xAxis.copy(yAxis).cross(fallbackAxis)
  }
  xAxis.normalize()
  const zAxis = xAxis.clone().cross(yAxis).normalize()
  return new Quaternion().setFromRotationMatrix(
    new Matrix4().makeBasis(xAxis, yAxis, zAxis),
  )
}
