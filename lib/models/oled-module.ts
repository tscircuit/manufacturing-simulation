import { createBoxMesh, createStandardMaterial } from "lib/scene/primitives"
import { BoxGeometry, Group, Mesh, MeshBasicMaterial } from "three"

/**
 * BuyDisplay ER-OLED015-2W: a 1.54 inch 128 x 64 white OLED on glass with a
 * 24-way, 0.5 mm pitch ribbon (12.5 mm wide, 36 mm long) leaving its front edge.
 */
export const OLED_MODULE = {
  glassWidthM: 0.04204,
  glassDepthM: 0.02722,
  glassThicknessM: 0.00145,
  activeWidthM: 0.035052,
  activeDepthM: 0.017516,
  ribbonWidthM: 0.0125,
} as const

export const OLED_SCREEN_COLORS = { off: 0x07080a, on: 0xe9f4ff } as const

/** Origin: centre of the glass's underside; the ribbon leaves toward +Z. */
export interface OledModule {
  group: Group
  /** The lit area; its colour changes when the controller is powered. */
  screen: Mesh<BoxGeometry, MeshBasicMaterial>
  /** The ribbon, hanging free until it is folded into the case. */
  ribbon: Group
}

export function createOledModule(): OledModule {
  const group = new Group()
  const { glassWidthM, glassDepthM, glassThicknessM } = OLED_MODULE
  group.add(
    createBoxMesh({
      size: [glassWidthM, glassThicknessM, glassDepthM],
      material: createStandardMaterial({
        color: 0x14171c,
        roughness: 0.15,
        metalness: 0.2,
      }),
      position: [0, glassThicknessM / 2, 0],
    }),
  )
  const screen = new Mesh(
    new BoxGeometry(OLED_MODULE.activeWidthM, 0.0001, OLED_MODULE.activeDepthM),
    new MeshBasicMaterial({ color: OLED_SCREEN_COLORS.off }),
  )
  // The active area sits 1 mm toward the rear of the glass.
  screen.position.set(0, glassThicknessM + 0.00005, -0.00105)
  group.add(screen)
  const ribbon = new Group()
  ribbon.position.set(0, 0.0002, glassDepthM / 2)
  ribbon.add(
    createBoxMesh({
      size: [OLED_MODULE.ribbonWidthM, 0.00015, 0.016],
      material: createStandardMaterial({ color: 0xb9742a, roughness: 0.5 }),
      position: [0, 0, 0.008],
    }),
    // The stiffened tail with the 24 contacts.
    createBoxMesh({
      size: [OLED_MODULE.ribbonWidthM, 0.0003, 0.0045],
      material: createStandardMaterial({ color: 0xd7b36a, roughness: 0.4 }),
      position: [0, 0, 0.018],
    }),
  )
  group.add(ribbon)
  return { group, screen, ribbon }
}
