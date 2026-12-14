import {
  type BldcEncoderBoard,
  createBldcEncoderBoard,
} from "lib/models/bldc-controller-pcb"
import {
  createBoxMesh,
  createCylinderMesh,
  createStandardMaterial,
} from "lib/scene/primitives"
import { STEEL_MATERIAL } from "lib/scene/shared-materials"
import { Group, Object3D } from "three"

/**
 * The A2212 outrunner (28 mm can, 24 mm tall) on the printed encoder holder
 * from rp2040-bldc-motor-controller/encoder-mount: a plate screwed to the
 * motor's base, two side walls that act as a stand, and four posts the
 * encoder board hangs from. The magnet cap is glued to the shaft's lower end
 * and holds a 6 x 3 mm disc magnet on its edge, 1.9 mm above the AS5047P.
 */
export const OUTRUNNER_RIG = {
  standHeightM: 0.0165,
  plateThicknessM: 0.0025,
  holderLengthM: 0.0315,
  holderWidthM: 0.034,
  motorRadiusM: 0.014,
  motorHeightM: 0.024,
  /** The encoder board's top face, below the motor's base plane. */
  boardTopBelowBaseM: 0.0106,
  capRadiusM: 0.0043,
  capLengthM: 0.0076,
} as const

const HOLDER_MATERIAL = createStandardMaterial({
  color: 0xe6e3da,
  roughness: 0.7,
})
const CAN_MATERIAL = createStandardMaterial({
  color: 0x23252a,
  metalness: 0.5,
  roughness: 0.4,
})
const STATOR_MATERIAL = createStandardMaterial({
  color: 0xb8742c,
  metalness: 0.4,
  roughness: 0.5,
})

/** Origin: centre of the stand's footprint on the bench; the shaft is the Y axis. */
export interface OutrunnerTestRig {
  group: Group
  /** The can, the shaft and the magnet cap: everything that spins. */
  rotor: Group
  /** The rig's own encoder board, hanging under the motor. */
  encoderBoard: BldcEncoderBoard
  /** Where the three phase leads leave the motor's base, U V W. */
  leadAnchors: Object3D[]
}

export function createOutrunnerTestRig(): OutrunnerTestRig {
  const group = new Group()
  const {
    standHeightM,
    plateThicknessM,
    holderLengthM,
    holderWidthM,
    motorRadiusM,
    motorHeightM,
  } = OUTRUNNER_RIG
  const baseY = standHeightM
  group.add(
    createBoxMesh({
      size: [holderLengthM, plateThicknessM, holderWidthM],
      material: HOLDER_MATERIAL,
      position: [0, baseY - plateThicknessM / 2, 0],
    }),
  )
  for (const sideZ of [-1, 1])
    group.add(
      createBoxMesh({
        size: [holderLengthM, standHeightM, 0.003],
        material: HOLDER_MATERIAL,
        position: [0, standHeightM / 2, sideZ * (holderWidthM / 2 - 0.0015)],
      }),
    )
  const boardTopY = baseY - OUTRUNNER_RIG.boardTopBelowBaseM
  // Four posts from the plate down to the encoder board's corners.
  for (const xSign of [-1, 1])
    for (const zSign of [-1, 1])
      group.add(
        createCylinderMesh({
          radiusTopM: 0.003,
          radiusBottomM: 0.003,
          heightM: baseY - plateThicknessM - boardTopY,
          material: HOLDER_MATERIAL,
          position: [
            xSign * 0.0085,
            (baseY - plateThicknessM + boardTopY) / 2,
            zSign * 0.0085,
          ],
          radialSegments: 12,
        }),
      )
  const encoderBoard = createBldcEncoderBoard()
  // The board's long axis lies along X with its plug toward -X, so the cable
  // leaves sideways; its sensor sits on the shaft axis.
  encoderBoard.group.rotation.y = -Math.PI / 2
  encoderBoard.group.position.set(-0.0065, boardTopY - 0.0016, 0)
  group.add(encoderBoard.group)
  // The stator end with the windings stays still.
  group.add(
    createCylinderMesh({
      radiusTopM: motorRadiusM * 0.96,
      radiusBottomM: motorRadiusM,
      heightM: 0.007,
      material: STATOR_MATERIAL,
      position: [0, baseY + 0.0035, 0],
      radialSegments: 28,
    }),
  )
  const rotor = new Group()
  rotor.position.y = baseY
  rotor.add(
    createCylinderMesh({
      radiusTopM: motorRadiusM,
      radiusBottomM: motorRadiusM,
      heightM: motorHeightM - 0.008,
      material: CAN_MATERIAL,
      position: [0, 0.008 + (motorHeightM - 0.008) / 2, 0],
      radialSegments: 28,
    }),
    // A stripe on the can, so its turning shows.
    createBoxMesh({
      size: [0.003, motorHeightM - 0.01, 0.0006],
      material: STEEL_MATERIAL,
      position: [0, 0.008 + (motorHeightM - 0.008) / 2, motorRadiusM],
    }),
    // The M6 propeller shaft above the can.
    createCylinderMesh({
      radiusTopM: 0.003,
      radiusBottomM: 0.003,
      heightM: 0.014,
      material: STEEL_MATERIAL,
      position: [0, motorHeightM + 0.007, 0],
      radialSegments: 12,
    }),
    // The printed magnet cap on the shaft's lower end, inside the holder.
    createCylinderMesh({
      radiusTopM: OUTRUNNER_RIG.capRadiusM,
      radiusBottomM: OUTRUNNER_RIG.capRadiusM,
      heightM: OUTRUNNER_RIG.capLengthM - 0.0006,
      material: CAN_MATERIAL,
      position: [0, -0.0006 - (OUTRUNNER_RIG.capLengthM - 0.0006) / 2, 0],
      radialSegments: 16,
    }),
  )
  group.add(rotor)
  // The three phase leads leave the stator end toward +Z, pointing down a little.
  const leadAnchors = [-1, 0, 1].map((index) => {
    const anchor = new Object3D()
    anchor.position.set(index * 0.005, baseY + 0.004, motorRadiusM * 0.9)
    anchor.rotation.x = Math.PI / 2
    group.add(anchor)
    return anchor
  })
  return { group, rotor, encoderBoard, leadAnchors }
}
