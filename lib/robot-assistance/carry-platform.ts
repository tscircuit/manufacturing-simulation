import { WORK_TABLE } from "lib/layout/station-layout"
import { createBoxMesh, createStandardMaterial } from "lib/scene/primitives"
import { Group, Quaternion, Vector3 } from "three"

const TABLE = WORK_TABLE.topHeightM
/** Tool reference for the horizontal motor in the robot's own frame. */
export const PLATFORM_GRIP_POINT: [number, number, number] = [
  -0.15,
  TABLE + 0.0404,
  0.21,
]
const DECK = TABLE - 0.005

/** A body-mounted shelf with passive locating saddles and spring keeper references. */
export function createCarryPlatform(
  localMotorQuaternion: Quaternion,
  localGripOffset: Vector3,
) {
  const root = new Group()
  root.name = "Onboard carrying platform"
  const metal = createStandardMaterial({
    color: 0x95a7af,
    metalness: 0.6,
    roughness: 0.4,
  })
  const teal = createStandardMaterial({ color: 0x197a70, roughness: 0.8 })
  const dark = createStandardMaterial({ color: 0x263e46, roughness: 0.7 })
  const box = (
    name: string,
    size: [number, number, number],
    p: [number, number, number],
    material = metal,
  ) => {
    const mesh = createBoxMesh({ size, position: p, material })
    mesh.name = name
    root.add(mesh)
    return mesh
  }
  box(
    "Platform structural shelf",
    [0.17, 0.012, 0.12],
    [-0.12, DECK - 0.006, 0.19],
  )
  box(
    "Platform mount tied to mast",
    [0.14, 0.035, 0.19],
    [-0.105, DECK - 0.035, 0.135],
    dark,
  )
  for (const x of [-0.17, -0.07]) {
    const brace = box(
      "Platform diagonal support",
      [0.008, 0.1, 0.018],
      [x, DECK - 0.06, 0.125],
      metal,
    )
    brace.rotation.x = -0.7
  }
  for (const x of [-0.205, -0.035])
    box(
      "Platform side rim",
      [0.005, 0.014, 0.12],
      [x, DECK + 0.007, 0.19],
      teal,
    )
  for (const z of [0.13, 0.25])
    box(
      "Platform end rim",
      [0.17, 0.014, 0.005],
      [-0.12, DECK + 0.007, z],
      teal,
    )
  const origin = new Vector3(...PLATFORM_GRIP_POINT).sub(localGripOffset)
  const height = PLATFORM_GRIP_POINT[1] - 0.02115 - DECK
  for (const z of [origin.z - 0.006, origin.z - 0.032])
    box(
      "Platform motor saddle",
      [0.035, height, 0.01],
      [origin.x, DECK + height / 2, z],
      teal,
    )
  const keepers: Group[] = []
  for (const x of [-1, 1])
    for (const z of [-1, 1]) {
      const keeper = new Group()
      keeper.name = "Passive spring keeper"
      root.add(keeper)
      const h = PLATFORM_GRIP_POINT[1] + 0.024 - DECK
      const stem = createBoxMesh({
        size: [0.004, h, 0.006],
        position: [
          PLATFORM_GRIP_POINT[0] + x * 0.026,
          DECK + h / 2,
          PLATFORM_GRIP_POINT[2] + z * 0.02,
        ],
        material: teal,
      })
      const lip = createBoxMesh({
        size: [0.008, 0.004, 0.006],
        position: [
          PLATFORM_GRIP_POINT[0] + x * 0.022,
          DECK + h,
          PLATFORM_GRIP_POINT[2] + z * 0.02,
        ],
        material: teal,
      })
      stem.name = "Keeper flexure reference"
      lip.name = "Keeper retaining lip"
      keeper.add(stem, lip)
      keepers.push(keeper)
    }
  const seat = new Group()
  seat.name = "Retained platform payload seat"
  seat.position.copy(origin)
  seat.quaternion.copy(localMotorQuaternion)
  root.add(seat)
  return { root, seat, keepers }
}
