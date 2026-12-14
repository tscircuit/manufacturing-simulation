import {
  createBoxMesh,
  createCircleHole,
  createCylinderMesh,
  createExtrudedMesh,
  createRectangleShape,
  createStandardMaterial,
} from "lib/scene/primitives"
import { STEEL_MATERIAL } from "lib/scene/shared-materials"
import { Group, Object3D } from "three"

/**
 * The Readytosky 2212 920KV outrunner and the printed parts that put an
 * encoder on it, from rp2040-bldc-motor-controller/encoder-mount: a holder
 * screwed to the motor's base and a cap on the shaft's end that carries the
 * magnet. Every part here shares one frame, so each sits at the motor's origin
 * when assembled: the origin is the centre of the motor's base plane and +Y
 * runs up into the motor.
 */
export const OUTRUNNER = {
  bodyRadiusM: 0.014,
  bodyHeightM: 0.024,
  /** The M6 propeller shaft above the can: 38 mm overall. */
  propShaftM: 0.014,
  /** Four M3 holes in the base, on 16 and 19 mm pitches. */
  screwOffsetXM: 0.008,
  screwOffsetZM: 0.0095,
} as const

export const ENCODER_HOLDER = {
  /** The plate under the motor's base. */
  plateM: 0.0025,
  /** The two side walls reach this far below the base and act as a stand. */
  standHeightM: 0.0165,
  /** The holder runs from the plug side (-X) to the far side. */
  plugSideXM: -0.0145,
  farSideXM: 0.017,
  widthM: 0.034,
  wallM: 0.003,
  /** The encoder board's top face, below the motor's base. */
  boardTopBelowBaseM: 0.0106,
  postRadiusM: 0.003,
  /** The posts stand on a 17 mm square around the shaft. */
  postOffsetM: 0.0085,
  /** The magnet cap turns in this hole with 1 mm to spare all round. */
  shaftHoleRadiusM: 0.0053,
} as const

export const MAGNET_CAP = {
  radiusM: 0.0043,
  /** The wide part stays this far below the motor's base, so it cannot rub. */
  topClearanceM: 0.0006,
  /** Its lower end, where the slot opens toward the sensor. */
  lengthM: 0.0076,
  neckRadiusM: 0.0015,
  /** Centre of the magnet standing on its edge in the slot, below the base. */
  magnetCenterBelowBaseM: 0.0046,
} as const

/** The lab's stock magnet: a 6 x 3 mm disc magnetised through its thickness. */
export const DISC_MAGNET = { radiusM: 0.003, thicknessM: 0.003 } as const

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
const MAGNET_MATERIAL = createStandardMaterial({
  color: 0xd6d9de,
  metalness: 0.9,
  roughness: 0.2,
})

export interface OutrunnerMotor {
  group: Group
  /** The can and the shaft: everything that spins. The magnet cap is glued to it. */
  rotor: Group
  /** Where the three phase leads leave the base, U V W, toward +Z. */
  leadAnchors: Object3D[]
}

export function createOutrunnerMotor(): OutrunnerMotor {
  const group = new Group()
  const { bodyRadiusM, bodyHeightM, propShaftM } = OUTRUNNER
  // The stator end with the windings stays still.
  group.add(
    createCylinderMesh({
      radiusTopM: bodyRadiusM * 0.96,
      radiusBottomM: bodyRadiusM,
      heightM: 0.007,
      material: STATOR_MATERIAL,
      position: [0, 0.0035, 0],
      radialSegments: 28,
    }),
  )
  const rotor = new Group()
  rotor.add(
    createCylinderMesh({
      radiusTopM: bodyRadiusM,
      radiusBottomM: bodyRadiusM,
      heightM: bodyHeightM - 0.008,
      material: CAN_MATERIAL,
      position: [0, 0.008 + (bodyHeightM - 0.008) / 2, 0],
      radialSegments: 28,
    }),
    // A stripe on the can, so its turning shows.
    createBoxMesh({
      size: [0.003, bodyHeightM - 0.01, 0.0006],
      material: STEEL_MATERIAL,
      position: [0, 0.008 + (bodyHeightM - 0.008) / 2, bodyRadiusM],
    }),
    createCylinderMesh({
      radiusTopM: 0.003,
      radiusBottomM: 0.003,
      heightM: propShaftM,
      material: STEEL_MATERIAL,
      position: [0, bodyHeightM + propShaftM / 2, 0],
      radialSegments: 12,
    }),
    // The shaft's lower end, flush with the base.
    createCylinderMesh({
      radiusTopM: 0.0016,
      radiusBottomM: 0.0016,
      heightM: 0.0004,
      material: STEEL_MATERIAL,
      position: [0, 0.0002, 0],
      radialSegments: 12,
    }),
  )
  group.add(rotor)
  const leadAnchors = [-1, 0, 1].map((index) => {
    const anchor = new Object3D()
    anchor.position.set(index * 0.005, 0.004, bodyRadiusM * 0.9)
    anchor.rotation.x = Math.PI / 2
    group.add(anchor)
    return anchor
  })
  return { group, rotor, leadAnchors }
}

export interface EncoderHolder {
  group: Group
  /** The pose of the encoder board hanging under the four posts, its sensor on the shaft's axis. */
  boardSeat: Object3D
}

/** The printed holder: a plate with a hole for the magnet cap, two walls to stand on and four posts. */
export function createEncoderHolder(): EncoderHolder {
  const group = new Group()
  const h = ENCODER_HOLDER
  const lengthM = h.farSideXM - h.plugSideXM
  const centerXM = (h.farSideXM + h.plugSideXM) / 2
  const plate = createRectangleShape({ widthM: lengthM, depthM: h.widthM })
  plate.holes.push(
    createCircleHole({ x: -centerXM, y: 0, radiusM: h.shaftHoleRadiusM }),
  )
  const plateMesh = createExtrudedMesh({
    shape: plate,
    depthM: h.plateM,
    material: HOLDER_MATERIAL,
    baseYM: -h.plateM,
  })
  plateMesh.position.x = centerXM
  group.add(plateMesh)
  for (const sideZ of [-1, 1])
    group.add(
      createBoxMesh({
        size: [lengthM, h.standHeightM, h.wallM],
        material: HOLDER_MATERIAL,
        position: [
          centerXM,
          -h.standHeightM / 2,
          sideZ * (h.widthM / 2 - h.wallM / 2),
        ],
      }),
    )
  for (const xSign of [-1, 1])
    for (const zSign of [-1, 1])
      group.add(
        createCylinderMesh({
          radiusTopM: h.postRadiusM,
          radiusBottomM: h.postRadiusM,
          heightM: h.boardTopBelowBaseM - h.plateM,
          material: HOLDER_MATERIAL,
          position: [
            xSign * h.postOffsetM,
            -(h.plateM + h.boardTopBelowBaseM) / 2,
            zSign * h.postOffsetM,
          ],
          radialSegments: 12,
        }),
      )
  // The board's long axis lies along X with its plug toward -X, so the cable
  // leaves sideways. Its sensor is 6.5 mm from its centre, on the shaft's axis.
  const boardSeat = new Object3D()
  boardSeat.rotation.y = -Math.PI / 2
  boardSeat.position.set(-0.0065, -h.boardTopBelowBaseM - 0.0016, 0)
  group.add(boardSeat)
  return { group, boardSeat }
}

/** The printed magnet cap: a short neck glued to the shaft's end and a body with an upright slot. */
export function createMagnetCap(): Group {
  const group = new Group()
  const c = MAGNET_CAP
  group.add(
    createCylinderMesh({
      radiusTopM: c.neckRadiusM,
      radiusBottomM: c.neckRadiusM,
      heightM: c.topClearanceM,
      material: HOLDER_MATERIAL,
      position: [0, -c.topClearanceM / 2, 0],
      radialSegments: 12,
    }),
    createCylinderMesh({
      radiusTopM: c.radiusM,
      radiusBottomM: c.radiusM,
      heightM: c.lengthM - c.topClearanceM,
      material: HOLDER_MATERIAL,
      position: [0, -(c.lengthM + c.topClearanceM) / 2, 0],
      radialSegments: 20,
    }),
    // The mouth of the 3.3 x 6.3 mm slot the magnet slides into, edge first.
    createBoxMesh({
      size: [0.0033, 0.0002, 0.0063],
      material: createStandardMaterial({ color: 0x2a2c30, roughness: 0.9 }),
      position: [0, -c.lengthM, 0],
    }),
  )
  return group
}

/** A 6 x 3 mm disc magnet. Origin at its centre; its flat faces (the poles) are up and down. */
export function createDiscMagnet(): Group {
  const group = new Group()
  group.add(
    createCylinderMesh({
      radiusTopM: DISC_MAGNET.radiusM,
      radiusBottomM: DISC_MAGNET.radiusM,
      heightM: DISC_MAGNET.thicknessM,
      material: MAGNET_MATERIAL,
      position: [0, 0, 0],
      radialSegments: 20,
    }),
  )
  return group
}

export const MOTOR_NEST = {
  sizeM: 0.052,
  heightM: 0.03,
  /** The can drops this far into the pocket; the propeller shaft goes on down the hole. */
  pocketDepthM: 0.014,
} as const

/**
 * A printed block that holds the motor upside down, base up, while the holder,
 * the cap and the encoder board go on from above. Origin: centre of its
 * underside.
 */
export function createMotorNest(): Group {
  const group = new Group()
  const { sizeM, heightM, pocketDepthM } = MOTOR_NEST
  const material = createStandardMaterial({ color: 0x4d5a66, roughness: 0.8 })
  const floorYM = heightM - pocketDepthM
  const base = createRectangleShape({ widthM: sizeM, depthM: sizeM })
  base.holes.push(createCircleHole({ x: 0, y: 0, radiusM: 0.0045 }))
  const rim = createRectangleShape({ widthM: sizeM, depthM: sizeM })
  rim.holes.push(
    createCircleHole({ x: 0, y: 0, radiusM: OUTRUNNER.bodyRadiusM + 0.0006 }),
  )
  group.add(
    createExtrudedMesh({ shape: base, depthM: floorYM, material }),
    createExtrudedMesh({
      shape: rim,
      depthM: pocketDepthM,
      material,
      baseYM: floorYM,
    }),
  )
  return group
}

/** A small bottle of instant glue with a fine nozzle. Origin: centre of its base. */
export function createGlueBottle(): Group {
  const group = new Group()
  group.add(
    createCylinderMesh({
      radiusTopM: 0.009,
      radiusBottomM: 0.01,
      heightM: 0.04,
      material: createStandardMaterial({ color: 0xf2f0ea, roughness: 0.5 }),
      position: [0, 0.02, 0],
      radialSegments: 16,
    }),
    createCylinderMesh({
      radiusTopM: 0.001,
      radiusBottomM: 0.005,
      heightM: 0.022,
      material: createStandardMaterial({ color: 0xd9412f, roughness: 0.5 }),
      position: [0, 0.051, 0],
      radialSegments: 12,
    }),
  )
  return group
}

/** Height of the glue bottle's nozzle tip above its base. */
export const GLUE_NOZZLE_TIP_M = 0.062

/**
 * Brass screws near the magnet, since steel ones would bend its field: M3 x 5
 * through the holder's plate into the motor's base, and M2.5 x 5 through the
 * encoder board into the posts' 4 mm pilot holes.
 */
export const BRASS_SCREWS = {
  m3x5: {
    headRadiusM: 0.00275,
    headHeightM: 0.0025,
    shankRadiusM: 0.0015,
    shankM: 0.005,
  },
  m2_5x5: {
    headRadiusM: 0.00225,
    headHeightM: 0.0017,
    shankRadiusM: 0.00125,
    shankM: 0.005,
  },
} as const

const BRASS_MATERIAL = createStandardMaterial({
  color: 0xc8a24a,
  metalness: 0.7,
  roughness: 0.35,
})

/** Origin under the head; the shank runs down -Y. */
export function createBrassScrew(size: keyof typeof BRASS_SCREWS): Group {
  const screw = BRASS_SCREWS[size]
  const group = new Group()
  group.add(
    createCylinderMesh({
      radiusTopM: screw.headRadiusM,
      radiusBottomM: screw.headRadiusM,
      heightM: screw.headHeightM,
      material: BRASS_MATERIAL,
      position: [0, screw.headHeightM / 2, 0],
      radialSegments: 12,
    }),
    createCylinderMesh({
      radiusTopM: screw.shankRadiusM,
      radiusBottomM: screw.shankRadiusM,
      heightM: screw.shankM,
      material: BRASS_MATERIAL,
      position: [0, -screw.shankM / 2, 0],
      radialSegments: 8,
    }),
  )
  return group
}
