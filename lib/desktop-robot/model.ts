import {
  Group,
  Mesh,
  MeshStandardMaterial,
  CylinderGeometry,
  Vector3,
  type Object3D,
} from "three"
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js"
import { createNema17Motor } from "lib/models/nema17-motor"
import { createControllerPcb } from "lib/models/controller-pcb"
import { DESKTOP_ARM, solveDesktopArm } from "./kinematics"
import type { RobotMotionState } from "lib/robot-assistance/robot-model"
import type { Point } from "lib/robot-assistance/motor-loading"
const white = new MeshStandardMaterial({ color: 0xe8ece8, roughness: 0.5 })
const dark = new MeshStandardMaterial({ color: 0x24353d, roughness: 0.6 })
const teal = new MeshStandardMaterial({ color: 0x008e80, roughness: 0.5 })
const steel = new MeshStandardMaterial({
  color: 0xa1aeb4,
  metalness: 0.6,
  roughness: 0.4,
})
function box(p: Object3D, name: string, size: Point, at: Point, mat = white) {
  const m = new Mesh(
    new RoundedBoxGeometry(
      ...size,
      2,
      Math.min(0.006, ...size.map((s) => s / 4)),
    ),
    mat,
  )
  m.name = name
  m.position.set(...at)
  m.castShadow = m.receiveShadow = true
  p.add(m)
  return m
}
function cylinder(
  p: Object3D,
  name: string,
  r: number,
  h: number,
  at: Point,
  mat = teal,
) {
  const m = new Mesh(new CylinderGeometry(r, r, h, 32), mat)
  m.name = name
  m.position.set(...at)
  m.castShadow = true
  p.add(m)
  return m
}
/** Coaxial NEMA17 + rear-mounted native controller, all inside removable covers. */
function joint(p: Object3D, name: string) {
  const housing = cylinder(
    p,
    `${name}: cycloidal concept housing`,
    0.039,
    0.105,
    [0, 0, 0],
    white,
  )
  housing.rotation.z = Math.PI / 2
  const internal = new Group()
  internal.name = `${name}: enclosed NEMA17 and RP2040 controller`
  internal.rotation.z = -Math.PI / 2
  internal.position.x = 0.008
  p.add(internal)
  internal.add(createNema17Motor().group)
  const pcb = createControllerPcb().group
  pcb.position.y = 0.046
  internal.add(pcb)
  const cap = cylinder(
    p,
    `${name}: service cap`,
    0.035,
    0.005,
    [0.055, 0, 0],
    dark,
  )
  cap.rotation.z = Math.PI / 2
  const output = cylinder(
    p,
    `${name}: output bearing cover`,
    0.029,
    0.008,
    [-0.057, 0, 0],
  )
  output.rotation.z = Math.PI / 2
}
function link(p: Object3D, name: string, length: number) {
  box(p, name, [0.047, 0.035, length], [0, 0, length / 2], white)
}
export function makeDesktopRobot(parent: Object3D) {
  const root = new Group()
  root.name = "Desktop NEMA17 packing concept"
  parent.add(root)
  box(root, "Bolted desktop base", DESKTOP_ARM.base, [0, 0.0325, 0], dark)
  box(
    root,
    "Enclosed USB-PD CM4 motherboard bay",
    [0.19, 0.043, 0.15],
    [0, 0.036, 0],
    white,
  )
  // Motherboard envelope only; the carrier CAD is not replaced with invented component geometry.
  const board = box(
    root,
    "90 × 98 mm USB-PD CM4 carrier envelope (unverified mounting)",
    [0.09, 0.0016, 0.098],
    [0, 0.025, 0],
    teal,
  )
  board.visible = false
  for (const x of [-0.083, 0.083])
    for (const z of [-0.062, 0.062])
      cylinder(
        root,
        "Base fixing bolt reference",
        0.004,
        0.003,
        [x, 0.067, z],
        steel,
      )
  cylinder(root, "J1 enclosed yaw drive", 0.048, 0.055, [0, 0.091, 0], white)
  const yaw = new Group()
  yaw.position.y = DESKTOP_ARM.shoulderHeight
  root.add(yaw)
  joint(yaw, "J2 shoulder")
  const upper = new Group()
  yaw.add(upper)
  link(upper, "Upper arm", DESKTOP_ARM.upper)
  const elbow = new Group()
  elbow.position.z = DESKTOP_ARM.upper
  upper.add(elbow)
  joint(elbow, "J3 elbow")
  const fore = new Group()
  elbow.add(fore)
  link(fore, "Forearm", DESKTOP_ARM.fore)
  const levelling = [0, 1].map((i) =>
    box(
      yaw,
      `Passive four-bar tie ${i + 1}`,
      [0.008, 0.008, i ? DESKTOP_ARM.fore : DESKTOP_ARM.upper],
      [0, 0, 0],
      dark,
    ),
  )
  const couplers = [0, 1].map((i) =>
    box(
      yaw,
      `Passive vertical coupler ${i + 1}`,
      [0.012, 0.035, 0.014],
      [-0.04, 0, 0],
      teal,
    ),
  )
  const wrist = new Group()
  wrist.position.z = DESKTOP_ARM.fore
  fore.add(wrist)
  cylinder(
    wrist,
    "Passive level wrist",
    0.026,
    0.065,
    [0, 0, 0],
    white,
  ).rotation.z = Math.PI / 2
  const spin = new Group()
  wrist.add(spin)
  const tcp = new Group()
  tcp.name = "Jaw pad TCP"
  tcp.position.y = -DESKTOP_ARM.toolDrop
  spin.add(tcp)
  cylinder(
    spin,
    "J4 coaxial wrist and enclosed controller",
    0.035,
    0.064,
    [0, -0.024, 0],
    white,
  )
  box(
    spin,
    "Quick-change tool flange",
    [0.065, 0.009, 0.062],
    [0, -0.06, 0],
    teal,
  )
  box(
    spin,
    "Enclosed NEMA17 lead-screw gripper",
    [0.066, 0.045, 0.066],
    [0, -0.0375, 0],
    white,
  )
  const fingers = [-1, 1].map((side) =>
    box(
      spin,
      "Replaceable padded jaw",
      [0.008, 0.045, 0.028],
      [side * 0.026, -0.0825, 0],
      dark,
    ),
  )
  // A shrouded wrist camera is beside, rather than inside, the grasp volume.
  box(
    spin,
    "Wrist camera shroud",
    [0.022, 0.02, 0.032],
    [0, -0.03, 0.055],
    dark,
  )
  cylinder(spin, "Camera lens", 0.006, 0.004, [0, -0.042, 0.055], steel)
  // Cable paths run within the rigid members; only short guarded flex loops cross pivots.
  for (const p of [yaw, elbow, wrist])
    box(
      p,
      "Pivot flex-loop guard",
      [0.025, 0.045, 0.025],
      [-0.04, -0.016, -0.015],
      dark,
    )
  // Base yaw motor is the same native model, protected by the plinth.
  const baseMotor = createNema17Motor().group
  baseMotor.position.y = 0.07
  root.add(baseMotor)
  const basePcb = createControllerPcb().group
  basePcb.position.y = 0.113
  root.add(basePcb)
  // Native motor / board geometry retained behind the closed wrist and jaw covers.
  const wristInternals = new Group()
  wristInternals.name = "J4 enclosed NEMA17 and RP2040 controller"
  spin.add(wristInternals)
  const wristMotor = createNema17Motor().group
  wristMotor.position.y = -0.052
  wristInternals.add(wristMotor)
  const wristPcb = createControllerPcb().group
  wristPcb.position.y = -0.006
  wristInternals.add(wristPcb)
  const jawInternals = new Group()
  jawInternals.name = "Jaw enclosed NEMA17 and RP2040 controller"
  jawInternals.rotation.z = -Math.PI / 2
  jawInternals.position.set(-0.022, -0.0375, 0)
  spin.add(jawInternals)
  jawInternals.add(createNema17Motor().group)
  const jawPcb = createControllerPcb().group
  jawPcb.position.y = 0.046
  jawInternals.add(jawPcb)
  // Service internals stay hidden with their opaque covers; no external PCB or loose wiring.
  root.traverse((o) => {
    if (o.name.includes("enclosed NEMA17")) o.visible = false
  })
  baseMotor.visible = basePcb.visible = false
  return {
    root,
    update(state: RobotMotionState) {
      root.position.set(...state.position)
      root.rotation.y = state.yaw
      const local = root
        .worldToLocal(new Vector3(...state.tool))
        .toArray() as Point
      const pose = solveDesktopArm(local)
      yaw.rotation.y = pose.yaw
      upper.rotation.x = -pose.shoulder
      fore.rotation.x = -pose.elbow
      wrist.rotation.x = -pose.level
      const elbowPoint = new Vector3(
        0,
        DESKTOP_ARM.upper * Math.sin(pose.shoulder),
        DESKTOP_ARM.upper * Math.cos(pose.shoulder),
      )
      const wristPoint = elbowPoint
        .clone()
        .add(
          new Vector3(
            0,
            DESKTOP_ARM.fore * Math.sin(pose.shoulder + pose.elbow),
            DESKTOP_ARM.fore * Math.cos(pose.shoulder + pose.elbow),
          ),
        )
      const anchors = [new Vector3(0, 0, 0), elbowPoint, wristPoint]
      levelling.forEach((bar, i) => {
        const a = anchors[i].clone().add(new Vector3(-0.04, -0.035, 0)),
          b = anchors[i + 1].clone().add(new Vector3(-0.04, -0.035, 0))
        bar.position.copy(a).lerp(b, 0.5)
        bar.quaternion.setFromUnitVectors(
          new Vector3(0, 0, 1),
          b.sub(a).normalize(),
        )
      })
      couplers.forEach((bar, i) =>
        bar.position.copy(anchors[i + 1]).add(new Vector3(-0.04, -0.0175, 0)),
      )
      spin.rotation.y = state.toolYaw - state.yaw - pose.yaw
      fingers.forEach(
        (f, i) =>
          (f.position.x =
            (i ? 1 : -1) * ((state.jawOpening ?? 0.05) / 2 + 0.004)),
      )
    },
  }
}
