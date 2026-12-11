import { createBoxMesh, createStandardMaterial } from "lib/scene/primitives"
import { Group, Object3D } from "three"

/**
 * Colour laser printer with automatic duplex for the instruction booklets,
 * about 410 x 465 x 252 mm (a Brother HL-L3280CDW class printer). Pages come
 * out face down into the tray on top. Origin on the table, front toward +Z.
 */
export const BOOKLET_PRINTER = {
  widthM: 0.41,
  depthM: 0.465,
  heightM: 0.252,
} as const

export interface BookletPrinter {
  group: Group
  /** Top of the output tray, where printed sheets pile up. */
  outputTray: Object3D
}

export function createBookletPrinter(): BookletPrinter {
  const group = new Group()
  const body = createStandardMaterial({ color: 0xe4e6e9, roughness: 0.5 })
  const trim = createStandardMaterial({ color: 0x3a3d42, roughness: 0.6 })
  const { widthM, depthM, heightM } = BOOKLET_PRINTER
  group.add(
    createBoxMesh({
      size: [widthM, heightM, depthM],
      material: body,
      position: [0, heightM / 2, 0],
    }),
    // The recessed output tray on top.
    createBoxMesh({
      size: [widthM - 0.12, 0.012, depthM - 0.16],
      material: trim,
      position: [-0.02, heightM - 0.006, -0.02],
    }),
    // Paper drawer and control panel.
    createBoxMesh({
      size: [widthM - 0.04, 0.07, 0.004],
      material: trim,
      position: [0, 0.05, depthM / 2 + 0.002],
    }),
    createBoxMesh({
      size: [0.1, 0.03, 0.06],
      material: trim,
      position: [widthM / 2 - 0.07, heightM - 0.01, depthM / 2 - 0.05],
    }),
  )
  const outputTray = new Object3D()
  outputTray.position.set(-0.02, heightM - 0.011, -0.02)
  group.add(outputTray)
  return { group, outputTray }
}
