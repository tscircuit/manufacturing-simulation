import type { MotorRack } from "lib/models/motor-rack"
import { createBoxMesh, createStandardMaterial } from "lib/scene/primitives"
import { Group, Object3D } from "three"

const TRAY_MATERIAL = createStandardMaterial({
  color: 0x23262b,
  roughness: 0.7,
})

export const BLDC_TRAY = {
  wallM: 0.006,
  floorM: 0.004,
  rimM: 0.01,
  handleOverhangM: 0.03,
} as const

/**
 * A black ESD tray with one row of large pockets (panels, or finished
 * controllers), finger grips at both ends and a coloured rim strip so the
 * trays are told apart. Each slot is the pose of whatever lies in the pocket,
 * resting on its floor.
 */
export function createBldcTray(params: {
  pocketCount: number
  pocketWidthM: number
  pocketDepthM: number
  rimColor: number
}): MotorRack {
  const { pocketCount, pocketWidthM, pocketDepthM } = params
  const { wallM, floorM, rimM, handleOverhangM } = BLDC_TRAY
  const pitchM = pocketWidthM + wallM
  const widthM = pocketCount * pitchM + wallM
  const depthM = pocketDepthM + 2 * wallM
  const group = new Group()
  group.add(
    createBoxMesh({
      size: [widthM, floorM, depthM],
      material: TRAY_MATERIAL,
      position: [0, floorM / 2, 0],
    }),
  )
  for (let wall = 0; wall <= pocketCount; wall++)
    group.add(
      createBoxMesh({
        size: [wallM, rimM, depthM],
        material: TRAY_MATERIAL,
        position: [(wall - pocketCount / 2) * pitchM, floorM + rimM / 2, 0],
      }),
    )
  for (const sideZ of [-1, 1])
    group.add(
      createBoxMesh({
        size: [widthM, rimM, wallM],
        material: TRAY_MATERIAL,
        position: [0, floorM + rimM / 2, sideZ * (depthM / 2 - wallM / 2)],
      }),
    )
  group.add(
    createBoxMesh({
      size: [widthM, 0.002, wallM],
      material: createStandardMaterial({
        color: params.rimColor,
        roughness: 0.5,
      }),
      position: [0, floorM + rimM + 0.001, depthM / 2 - wallM / 2],
    }),
  )
  const slots: Object3D[] = []
  for (let pocket = 0; pocket < pocketCount; pocket++) {
    const slot = new Object3D()
    slot.position.set((pocket - (pocketCount - 1) / 2) * pitchM, floorM, 0)
    group.add(slot)
    slots.push(slot)
  }
  const handleX = widthM / 2 + handleOverhangM / 2
  for (const sideX of [-1, 1])
    group.add(
      createBoxMesh({
        size: [handleOverhangM, 0.008, 0.08],
        material: TRAY_MATERIAL,
        position: [sideX * handleX, floorM + rimM - 0.004, 0],
      }),
    )
  const leftHandle = new Object3D()
  leftHandle.position.set(-handleX, floorM + rimM, 0)
  const rightHandle = new Object3D()
  rightHandle.position.set(handleX, floorM + rimM, 0)
  group.add(leftHandle, rightHandle)
  return {
    group,
    slots,
    occupants: slots.map(() => null),
    leftHandle,
    rightHandle,
  }
}
