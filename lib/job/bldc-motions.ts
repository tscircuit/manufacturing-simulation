import type { Pose } from "lib/job/bldc-poses"
import type { OperatorHand } from "lib/operator/create-operator"
import type { SimContext } from "lib/simulation/sim-context"
import type { SimTask } from "lib/tasks/coroutines"
import { grabObject, moveObject, releaseHand } from "lib/tasks/operator-motions"
import { type Object3D, Vector3 } from "three"

/** Take hold of a part and carry it to its pose; the hand stays on it. */
export function* carryTo(
  params: {
    object: Object3D
    pose: Pose
    hand: OperatorHand
    /** Where the fingers close, in the part's own frame. */
    gripPoint?: Vector3
    fingerCurl?: number
    seconds?: number
    arcHeightM?: number
  },
  ctx: SimContext,
): SimTask {
  yield* grabObject({
    hand: params.hand,
    object: params.object,
    localGripPoint: params.gripPoint ?? new Vector3(0, 0.004, 0),
    fingerCurl: params.fingerCurl ?? 0.8,
    durationSeconds: 0.6,
  })
  yield* moveObject(
    {
      object: params.object,
      hand: params.hand,
      parent: params.pose.parent,
      localPosition: params.pose.position,
      localQuaternion: params.pose.quaternion,
      durationSeconds: params.seconds ?? 0.9,
      arcHeightM: params.arcHeightM ?? 0.06,
    },
    ctx,
  )
}

/** Carry a part to its pose and let go. */
export function* place(
  params: Parameters<typeof carryTo>[0],
  ctx: SimContext,
): SimTask {
  yield* carryTo(params, ctx)
  yield* releaseHand(params.hand)
}
