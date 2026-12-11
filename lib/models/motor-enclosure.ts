import type { EnclosureColor } from "lib/job/shopify-orders"
import {
  createBoxMesh,
  createCylinderMesh,
  createExtrudedMesh,
  createOctagonShape,
  createStandardMaterial,
} from "lib/scene/primitives"
import { Group, Object3D, Path } from "three"

/**
 * The flat-top enclosure on the back of the integrated motor: the R1 tray that
 * sits on the motor's back face and holds the controller board, and the R2
 * cover over it. 45.30 x 45.32 mm footprint, 12.30 mm behind the motor
 * (shop.tscircuit.com specifications). Black HT-PLA Pro or gray PPS-CF10.
 * Origin of each part: centre of its underside. The USB-C openings face local
 * -X (DATA and PWR, like the board's edge) and the motor JST opening faces -Z.
 */
export const MOTOR_ENCLOSURE = {
  sizeM: 0.0453,
  /** The R4.5 corners, drawn as clipped corners. */
  cornerClipM: 0.0045,
  totalHeightM: 0.0123,
  coverThicknessM: 0.003,
  wallM: 0.0016,
  floorM: 0.0012,
  /** The board sits on standoffs this far above the motor's back face. */
  pcbAboveBackfaceM: 0.003,
} as const

export const ENCLOSURE_TRAY_HEIGHT_M =
  MOTOR_ENCLOSURE.totalHeightM - MOTOR_ENCLOSURE.coverThicknessM

const ENCLOSURE_COLORS: Record<EnclosureColor, number> = {
  black: 0x1d1f22,
  gray: 0x5b6068,
}
const OPENING_MATERIAL = createStandardMaterial({
  color: 0x050506,
  roughness: 0.9,
})

/** The octagon outline inset by `insetM`, as a hole path. */
function createOctagonPath(insetM: number): Path {
  const half = MOTOR_ENCLOSURE.sizeM / 2 - insetM
  const inner = half - MOTOR_ENCLOSURE.cornerClipM + insetM * 0.4
  const corners: Array<[number, number]> = [
    [-inner, -half],
    [inner, -half],
    [half, -inner],
    [half, inner],
    [inner, half],
    [-inner, half],
    [-half, inner],
    [-half, -inner],
  ]
  const path = new Path()
  path.moveTo(...corners[0])
  for (const corner of corners.slice(1)) path.lineTo(...corner)
  path.closePath()
  return path
}

export interface EnclosureCover {
  group: Group
  /** Where the lid sticker goes, on top of the cover. */
  stickerSpot: Object3D
}

/** The R1 tray: a floor and walls, open on top, with the USB-C and JST openings. */
export function createEnclosureTray(params: { color: EnclosureColor }): Group {
  const e = MOTOR_ENCLOSURE
  const material = createStandardMaterial({
    color: ENCLOSURE_COLORS[params.color],
    roughness: 0.75,
  })
  const tray = new Group()
  tray.add(
    createExtrudedMesh({
      shape: createOctagonShape({ sizeM: e.sizeM, cornerClipM: e.cornerClipM }),
      depthM: e.floorM,
      material,
    }),
  )
  const walls = createOctagonShape({
    sizeM: e.sizeM,
    cornerClipM: e.cornerClipM,
  })
  walls.holes.push(createOctagonPath(e.wallM))
  tray.add(
    createExtrudedMesh({
      shape: walls,
      depthM: ENCLOSURE_TRAY_HEIGHT_M - e.floorM,
      material,
      baseYM: e.floorM,
    }),
  )
  // DATA and PWR USB-C openings on the -X wall, the motor JST opening on -Z.
  const usbYM = e.pcbAboveBackfaceM + 0.0016 + 0.0016
  for (const zM of [-0.006, 0.007])
    tray.add(
      createBoxMesh({
        size: [0.0006, 0.0034, 0.009],
        material: OPENING_MATERIAL,
        position: [-e.sizeM / 2 - 0.0002, usbYM, zM],
      }),
    )
  tray.add(
    createBoxMesh({
      size: [0.011, 0.005, 0.0006],
      material: OPENING_MATERIAL,
      position: [0.004, usbYM + 0.001, -e.sizeM / 2 - 0.0002],
    }),
  )
  return tray
}

/** The R2 cover: a flat lid with the four bolt holes at the 31 mm pitch. */
export function createEnclosureCover(params: {
  color: EnclosureColor
}): EnclosureCover {
  const e = MOTOR_ENCLOSURE
  const material = createStandardMaterial({
    color: ENCLOSURE_COLORS[params.color],
    roughness: 0.7,
  })
  const group = new Group()
  group.add(
    createExtrudedMesh({
      shape: createOctagonShape({ sizeM: e.sizeM, cornerClipM: e.cornerClipM }),
      depthM: e.coverThicknessM,
      material,
    }),
  )
  for (const xSign of [-1, 1])
    for (const zSign of [-1, 1])
      group.add(
        createCylinderMesh({
          radiusTopM: 0.0029,
          radiusBottomM: 0.0029,
          heightM: 0.0004,
          material: OPENING_MATERIAL,
          position: [
            xSign * 0.0155,
            e.coverThicknessM + 0.0001,
            zSign * 0.0155,
          ],
          radialSegments: 16,
        }),
      )
  const stickerSpot = new Object3D()
  stickerSpot.position.set(0, e.coverThicknessM, 0)
  group.add(stickerSpot)
  return { group, stickerSpot }
}
