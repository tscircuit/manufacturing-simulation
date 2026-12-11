import {
  Group,
  Mesh,
  MeshStandardMaterial,
  CylinderGeometry,
  SphereGeometry,
  BoxGeometry,
  Vector3,
  type Object3D,
  type Material,
} from "three"
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js"
import {
  ARM_LENGTH,
  MAST_LIFT,
  solveArm,
  type Point,
  type MotorLoadingSimulation,
} from "./motor-loading"
const WHITE = new MeshStandardMaterial({ color: 0xe9ede8, roughness: 0.55 })
const DARK = new MeshStandardMaterial({ color: 0x263e46, roughness: 0.7 })
const TEAL = new MeshStandardMaterial({ color: 0x168d7d, roughness: 0.5 })
const METAL = new MeshStandardMaterial({
  color: 0x95a7af,
  roughness: 0.4,
  metalness: 0.65,
})
const RUBBER = new MeshStandardMaterial({ color: 0x182c32, roughness: 0.9 })
const WOOD = new MeshStandardMaterial({ color: 0xc7af8b, roughness: 0.9 })
const PINK = new MeshStandardMaterial({ color: 0xe6a6bb, roughness: 1 })
const GREEN = new MeshStandardMaterial({ color: 0x167c58, roughness: 0.7 })
const AMBER = new MeshStandardMaterial({ color: 0xc28a3b, roughness: 0.8 })
const RED = new MeshStandardMaterial({ color: 0xd55245, roughness: 0.8 })
const SKIN = new MeshStandardMaterial({ color: 0xc69b7c, roughness: 0.9 })
const BLUE = new MeshStandardMaterial({ color: 0x527990, roughness: 0.9 })

function box(
  parent: Object3D,
  size: Point,
  at: Point,
  material = WHITE,
  radius = 0.003,
): Mesh {
  const geometry =
    radius > 0
      ? new RoundedBoxGeometry(
          ...size,
          2,
          Math.min(radius, Math.min(...size) / 3),
        )
      : new BoxGeometry(...size)
  const mesh = new Mesh(geometry, material)
  mesh.position.set(...at)
  mesh.castShadow = true
  mesh.receiveShadow = true
  parent.add(mesh)
  return mesh
}
function cylinder(
  parent: Object3D,
  radius: number,
  height: number,
  at: Point,
  material = DARK,
): Mesh {
  const mesh = new Mesh(
    new CylinderGeometry(radius, radius, height, 28),
    material,
  )
  mesh.position.set(...at)
  mesh.castShadow = true
  parent.add(mesh)
  return mesh
}
function sphere(
  parent: Object3D,
  radius: number,
  at: Point,
  material: Material,
): Mesh {
  const mesh = new Mesh(new SphereGeometry(radius, 24, 16), material)
  mesh.position.set(...at)
  mesh.castShadow = true
  parent.add(mesh)
  return mesh
}
export function makeRobot(parent: Object3D) {
  const root = new Group()
  root.name = "mobile-motor-loader"
  parent.add(root)
  box(root, [0.438, 0.068, 0.33], [0, 0.1, 0], DARK, 0.025)
  box(root, [0.422, 0.025, 0.466], [0, 0.139, 0], DARK, 0.01)
  box(root, [0.416, 0.098, 0.46], [0, 0.193, 0], WHITE, 0.03)
  box(root, [0.38, 0.018, 0.42], [0, 0.252, 0], WHITE, 0.008)
  const wheels = [-0.185, 0.185].map((x) => {
    const wheel = cylinder(root, 0.0625, 0.03, [x, 0.0625, 0], RUBBER)
    wheel.rotation.z = Math.PI / 2
    const cap = cylinder(wheel, 0.026, 0.033, [0, 0, 0], TEAL)
    box(cap, [0.04, 0.002, 0.005], [0, 0.018, 0], METAL)
    return wheel
  })
  for (const z of [-0.165, 0.165]) sphere(root, 0.032, [0, 0.032, z], RUBBER)
  box(
    root,
    [0.136, 0.468 + MAST_LIFT, 0.112],
    [0, 0.52 + MAST_LIFT / 2, 0.04],
    WHITE,
    0.022,
  )
  const upper = new Group()
  upper.position.y = MAST_LIFT
  root.add(upper)
  box(upper, [0.105, 0.34, 0.003], [0, 0.5, -0.018], DARK)
  box(upper, [0.07, 0.045, 0.16], [0, 0.672, -0.08], DARK, 0.012)
  box(upper, [0.235, 0.035, 0.21], [0, 0.705, -0.1], WHITE, 0.012)
  box(upper, [0.215, 0.006, 0.19], [0, 0.724, -0.1], DARK)
  for (const x of [-0.065, 0.015])
    box(upper, [0.03, 0.01, 0.03], [x, 0.729, -0.09], TEAL)
  // Route the camera support behind the cassette, outside its pickup path.
  box(upper, [0.13, 0.018, 0.04], [-0.11, 0.746, 0.035], WHITE)
  box(upper, [0.044, 0.018, 0.23], [-0.17, 0.746, -0.065], WHITE)
  box(upper, [0.044, 0.225, 0.064], [-0.17, 0.864, -0.16], WHITE, 0.016)
  box(upper, [0.118, 0.06, 0.102], [-0.17, 0.994, -0.137], WHITE, 0.018)
  box(upper, [0.09, 0.028, 0.004], [-0.17, 0.995, -0.084], DARK)
  for (const x of [-0.196, -0.144])
    sphere(upper, 0.008, [x, 0.995, -0.08], METAL)
  cylinder(upper, 0.035, 0.025, [-0.11, 0.275, 0.15], DARK)
  cylinder(upper, 0.017, 0.015, [-0.14, 0.28, -0.12], RED)
  box(upper, [0.1, 0.02, 0.003], [0, 0.195, 0.232], DARK)
  box(upper, [0.1, 0.028, 0.145], [0, 0.788, 0.105], DARK, 0.01)
  cylinder(upper, 0.043, 0.135, [0, 0.862, 0.14], WHITE)
  const shoulder = new Group()
  shoulder.position.set(0, 0.931, 0.14)
  upper.add(shoulder)
  box(shoulder, [0.056, 0.03, 0.215], [0, 0, ARM_LENGTH / 2], WHITE, 0.012)
  cylinder(shoulder, 0.033, 0.018, [0, 0.023, 0], DARK)
  const elbow = new Group()
  elbow.position.set(0, 0.035, ARM_LENGTH)
  shoulder.add(elbow)
  cylinder(elbow, 0.032, 0.06, [0, -0.05, 0], DARK)
  box(elbow, [0.056, 0.03, 0.215], [0, 0, ARM_LENGTH / 2], WHITE, 0.012)
  cylinder(elbow, 0.033, 0.018, [0, 0.022, 0], DARK)
  const rods = [-0.018, 0.018].map((x) =>
    cylinder(elbow, 0.003, 1, [x, 0, ARM_LENGTH], METAL),
  )
  const tool = new Group()
  upper.add(tool)
  cylinder(tool, 0.026, 0.05, [0, 0.08, 0], TEAL)
  box(tool, [0.052, 0.025, 0.04], [0, 0.045, 0], WHITE)
  const jaws = [-1, 1].map((side) =>
    box(tool, [0.004, 0.045, 0.016], [side * 0.026, 0.008, 0], DARK),
  )
  box(tool, [0.022, 0.025, 0.025], [-0.014, 0.07, 0], DARK)
  return {
    root,
    update(sim: MotorLoadingSimulation) {
      root.position.set(...sim.position)
      root.rotation.y = sim.yaw
      wheels.forEach((wheel, i) => {
        wheel.rotation.y = i ? sim.wheelRight : sim.wheelLeft
      })
      const local = root.worldToLocal(new Vector3(...sim.tool))
      const angles = solveArm(local.x, local.z - 0.14)
      shoulder.rotation.y = angles.shoulder
      elbow.rotation.y = angles.elbow
      tool.position.set(local.x, local.y - MAST_LIFT, local.z)
      tool.rotation.y = sim.toolYaw
      const length = 0.966 - (local.y - MAST_LIFT + 0.07)
      rods.forEach((rod) => {
        rod.scale.y = Math.max(0.01, length)
        rod.position.y = -length / 2
      })
      const gripping = !!sim.held || sim.action?.kind === "grip"
      const halfGrip = 0.02315
      jaws.forEach((jaw, i) => {
        jaw.position.x = (i ? 1 : -1) * (gripping ? halfGrip : 0.026)
      })
    },
  }
}
