import { expect, test } from "bun:test"
import { OPERATOR_BODY } from "lib/operator/operator-body"
import { solveTwoBoneIk } from "lib/operator/solve-two-bone-ik"
import { Vector3 } from "three"

test("solveTwoBoneIk preserves rigid bone lengths when reach aligns with pole or root", () => {
  const shoulder = new Vector3(0, 1.4, 0)
  const armPole = new Vector3(-0.45, -0.3, -1)
  const armTarget = shoulder
    .clone()
    .addScaledVector(armPole.clone().negate().normalize(), 0.45)
  const arm = solveTwoBoneIk({
    rootPosition: shoulder,
    targetPosition: armTarget,
    upperLengthM: OPERATOR_BODY.upperArmLengthM,
    lowerLengthM: OPERATOR_BODY.forearmLengthM,
    poleDirection: armPole,
  })
  expect(shoulder.distanceTo(arm.jointPosition)).toBeCloseTo(
    OPERATOR_BODY.upperArmLengthM,
    6,
  )
  expect(arm.jointPosition.distanceTo(arm.endPosition)).toBeCloseTo(
    OPERATOR_BODY.forearmLengthM,
    6,
  )

  const hip = new Vector3(0, 0.9, 0)
  const leg = solveTwoBoneIk({
    rootPosition: hip,
    targetPosition: new Vector3(0, 0.9, 0.5),
    upperLengthM: 0.45,
    lowerLengthM: 0.43,
    poleDirection: new Vector3(0, 0, 1),
  })
  expect(hip.distanceTo(leg.jointPosition)).toBeCloseTo(0.45, 6)
  expect(leg.jointPosition.distanceTo(leg.endPosition)).toBeCloseTo(0.43, 6)

  const coincident = solveTwoBoneIk({
    rootPosition: shoulder,
    targetPosition: shoulder.clone(),
    upperLengthM: 0.31,
    lowerLengthM: 0.27,
    poleDirection: armPole,
  })
  expect(shoulder.distanceTo(coincident.jointPosition)).toBeCloseTo(0.31, 6)
  expect(
    coincident.jointPosition.distanceTo(coincident.endPosition),
  ).toBeCloseTo(0.27, 6)
})
