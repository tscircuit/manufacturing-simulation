import { MOTOR_ENCLOSURE } from "lib/models/motor-enclosure"
import { NEMA17 } from "lib/models/nema17-motor"
import { createBoxMesh, createStandardMaterial } from "lib/scene/primitives"
import { Group, Object3D, Quaternion, Vector3 } from "three"

/**
 * Printed TPU insert for the original 7 x 4 x 3 in mailer, one per order:
 * a lower cradle and a keyed upper, 174.8 x 98.6 x 74.8 mm closed, each half
 * 37.4 mm. Sized for 1, 2 or 3 integrated motors (tscircuit/product-packaging,
 * foam-insert and multi-motor inserts). Motors lie on their side across the
 * width, shaft directions alternating, half sunk in each cradle. Origin: the
 * centre of the lower's underside, length along X.
 */
export const TPU_INSERT = {
  lengthM: 0.1748,
  widthM: 0.0986,
  halfHeightM: 0.0374,
} as const

/** P1S slicer estimates for both halves on one plate, from the packaging repo. */
export const TPU_INSERT_PRINT = {
  1: { grams: 92.28, seconds: 3 * 3600 + 16 * 60 + 29 },
  2: { grams: 104.81, seconds: 3 * 3600 + 44 * 60 },
  3: { grams: 124.31, seconds: 4 * 3600 + 11 * 60 },
} as const

/**
 * Motor positions from the repo's layouts.json, in mm from the insert's
 * corner: [along the length, across the width (centre of the assembly), yaw
 * degrees, roll quarter-turns]. The single-motor insert uses the first seat.
 */
const MOTOR_LAYOUTS: Record<
  1 | 2 | 3,
  Array<[number, number, number, number]>
> = {
  1: [[27.6, 56.5, 0, 0]],
  2: [
    [27.6, 56.5, 0, 0],
    [86.8, 41.9, 180, 0],
  ],
  3: [
    [27.8, 56.7, 0, 0],
    [87.4, 41.9, 180, 0],
    [147, 56.7, 0, 1],
  ],
}

/** Shaft tip to rear lid of the motor as modelled: 24 mm shaft, body, enclosure. */
const ASSEMBLY_SHAFT_M = 0.024
const ASSEMBLY_REAR_M = NEMA17.backfaceHeightM + MOTOR_ENCLOSURE.totalHeightM
/** Mount face to the middle of the whole assembly, along its axis. */
const MOUNT_FACE_TO_CENTER_M = (ASSEMBLY_REAR_M - ASSEMBLY_SHAFT_M) / 2

export interface TpuInsert {
  lower: Group
  upper: Group
  /** Where each motor's mount face goes, in lower coordinates, motor +Y along its axis. */
  motorSpots: Object3D[]
  motorCount: 1 | 2 | 3
}

/** Light grey-blue so the printed TPU reads against the white mailer. */
const TPU_MATERIAL = createStandardMaterial({ color: 0xa9b7c4, roughness: 1 })
const CRADLE_MATERIAL = createStandardMaterial({
  color: 0x9aa1a8,
  roughness: 1,
})

export function createTpuInsert(params: { motorCount: 1 | 2 | 3 }): TpuInsert {
  const { lengthM, widthM, halfHeightM } = TPU_INSERT
  const lower = new Group()
  lower.add(
    createBoxMesh({
      size: [lengthM, halfHeightM, widthM],
      material: TPU_MATERIAL,
      position: [0, halfHeightM / 2, 0],
    }),
  )
  const upper = new Group()
  upper.add(
    createBoxMesh({
      size: [lengthM, halfHeightM, widthM],
      material: TPU_MATERIAL,
      position: [0, halfHeightM / 2, 0],
    }),
  )
  const assemblyLengthM = ASSEMBLY_REAR_M + ASSEMBLY_SHAFT_M
  const motorSpots = MOTOR_LAYOUTS[params.motorCount].map(
    ([alongMm, acrossMm, yawDeg]) => {
      const x = alongMm / 1000 - lengthM / 2
      const centerZ = acrossMm / 1000 - widthM / 2
      const direction = yawDeg === 180 ? -1 : 1
      // The cradle cut, seen on the lower's top face.
      lower.add(
        createBoxMesh({
          size: [NEMA17.faceSizeM + 0.003, 0.0006, assemblyLengthM + 0.003],
          material: CRADLE_MATERIAL,
          position: [x, halfHeightM + 0.0002, centerZ],
        }),
      )
      const spot = new Object3D()
      spot.position.set(
        x,
        halfHeightM,
        centerZ - direction * MOUNT_FACE_TO_CENTER_M,
      )
      // Motor +Y (its axis, toward the back) lies along +Z, or -Z when turned
      // round, rolled so the cable socket and loop face down into the lower
      // cradle's lead recess instead of standing up toward the lid. (The
      // repo's layouts also roll the third seat; here every loop goes down.)
      spot.quaternion
        .setFromAxisAngle(new Vector3(0, 1, 0), (yawDeg * Math.PI) / 180)
        .multiply(
          new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), Math.PI / 2),
        )
        .multiply(
          new Quaternion().setFromAxisAngle(
            new Vector3(0, 1, 0),
            // Socket down: the loop tucks into the lower cradle on every seat.
            Math.PI,
          ),
        )
      lower.add(spot)
      return spot
    },
  )
  return { lower, upper, motorSpots, motorCount: params.motorCount }
}
