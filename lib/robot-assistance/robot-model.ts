import {
  Group,
  Mesh,
  MeshStandardMaterial,
  CylinderGeometry,
  BoxGeometry,
  CatmullRomCurve3,
  TubeGeometry,
  Quaternion,
  Vector3,
  type Object3D,
} from "three"
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js"
import { WORK_TABLE } from "lib/layout/station-layout"
import {
  ARM_LENGTH,
  SHOULDER_FORWARD,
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
const BRASS = new MeshStandardMaterial({
  color: 0xc5a35b,
  roughness: 0.4,
  metalness: 0.6,
})
const RED = new MeshStandardMaterial({ color: 0xd55245, roughness: 0.8 })
const TABLE = WORK_TABLE.topHeightM

function box(
  parent: Object3D,
  name: string,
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
  mesh.name = name
  mesh.position.set(...at)
  mesh.castShadow = mesh.receiveShadow = true
  parent.add(mesh)
  return mesh
}
function cylinder(
  parent: Object3D,
  name: string,
  radius: number,
  height: number,
  at: Point,
  material = DARK,
): Mesh {
  const mesh = new Mesh(
    new CylinderGeometry(radius, radius, height, 24),
    material,
  )
  mesh.name = name
  mesh.position.set(...at)
  mesh.castShadow = mesh.receiveShadow = true
  parent.add(mesh)
  return mesh
}
function thread(
  parent: Object3D,
  name: string,
  radius: number,
  length: number,
  lead: number,
  at: Point,
  hand = 1,
) {
  const points: Vector3[] = []
  const count = Math.ceil((length / lead) * 16)
  for (let i = 0; i <= count; i++) {
    const t = i / count,
      angle = ((t * length) / lead) * Math.PI * 2 * hand
    points.push(
      new Vector3(
        radius * Math.cos(angle),
        (t - 0.5) * length,
        radius * Math.sin(angle),
      ),
    )
  }
  const mesh = new Mesh(
    new TubeGeometry(new CatmullRomCurve3(points), count, 0.00035, 4, false),
    METAL,
  )
  mesh.name = name
  mesh.position.set(...at)
  parent.add(mesh)
  return mesh
}

/** The native manufacturing viewer owns this model; there is no separate design viewer. */
export function makeRobot(parent: Object3D) {
  const root = new Group()
  root.name = "mobile-motor-loader"
  parent.add(root)
  box(root, "Steel chassis", [0.402, 0.048, 0.432], [0, 0.098, 0], DARK, 0.012)
  box(root, "Low battery enclosure", [0.3, 0.07, 0.3], [0, 0.123, -0.035], DARK)
  box(root, "Bumper", [0.422, 0.025, 0.466], [0, 0.139, 0], DARK, 0.01)
  box(
    root,
    "Removable base covers",
    [0.416, 0.098, 0.46],
    [0, 0.193, 0],
    WHITE,
    0.03,
  )
  box(
    root,
    "Chassis top deck",
    [0.38, 0.018, 0.42],
    [0, 0.252, 0],
    WHITE,
    0.008,
  )

  // Four fixed wheels on two normal front/rear axle positions. No casters or feet.
  const wheels: { tire: Mesh; side: number }[] = []
  for (const z of [-0.16, 0.16]) {
    const axle = cylinder(
      root,
      "Wheel axle",
      0.009,
      0.37,
      [0, 0.0625, z],
      METAL,
    )
    axle.rotation.z = Math.PI / 2
    for (const side of [-1, 1]) {
      const tire = cylinder(
        root,
        "Fixed road wheel",
        0.0625,
        0.03,
        [side * 0.185, 0.0625, z],
        RUBBER,
      )
      tire.rotation.z = Math.PI / 2
      cylinder(tire, "Wheel hub", 0.028, 0.033, [0, 0, 0], TEAL)
      box(
        tire,
        "Wheel spoke",
        [0.042, 0.002, 0.006],
        [0, side * 0.018, 0],
        METAL,
      )
      wheels.push({ tire, side })
    }
  }
  cylinder(root, "Stop bezel", 0.025, 0.018, [-0.14, 0.273, -0.12], DARK)
  cylinder(root, "Emergency stop", 0.018, 0.016, [-0.14, 0.288, -0.12], RED)
  box(root, "Front range sensor", [0.1, 0.025, 0.004], [0, 0.194, 0.232], DARK)

  // A rigid mast, two rails and a rotating screw. No pneumatic or piston geometry.
  const mastTop = TABLE + 0.43
  for (const x of [-0.055, 0.055]) {
    box(
      root,
      "Aluminium mast extrusion",
      [0.04, mastTop - 0.27, 0.08],
      [x, (mastTop + 0.27) / 2, 0.04],
      METAL,
    )
    box(
      root,
      "Vertical guide rail",
      [0.012, 0.36, 0.012],
      [x, TABLE + 0.22, 0.105],
      DARK,
      0.001,
    )
    box(root, "Mast base bracket", [0.06, 0.11, 0.14], [x, 0.305, 0.025], DARK)
  }
  box(
    root,
    "Rear mast cover",
    [0.155, mastTop - 0.32, 0.016],
    [0, (mastTop + 0.32) / 2, -0.009],
    WHITE,
    0.008,
  )
  box(root, "Rail top bridge", [0.16, 0.02, 0.1], [0, mastTop, 0.045], DARK)
  const screw = new Group()
  screw.name = "Z ball screw"
  screw.position.set(0, TABLE + 0.2175, 0.103)
  root.add(screw)
  cylinder(screw, "Z screw root", 0.0055, 0.405, [0, 0, 0], METAL)
  thread(screw, "Z screw helical reference", 0.0057, 0.39, 0.004, [0, 0, 0])
  for (const y of [TABLE + 0.015, TABLE + 0.42])
    box(
      root,
      "Z screw bearing support",
      [0.034, 0.022, 0.034],
      [0, y, 0.103],
      DARK,
    )
  box(
    root,
    "Z stepper motor and brake",
    [0.044, 0.06, 0.044],
    [0, TABLE + 0.475, 0.103],
    DARK,
  )
  cylinder(
    root,
    "Z motor shaft coupling",
    0.01,
    0.026,
    [0, TABLE + 0.433, 0.103],
    TEAL,
  )

  // One fixed overview camera remains behind the working arm.
  box(
    root,
    "Rear camera support",
    [0.11, 0.018, 0.045],
    [-0.06, TABLE + 0.355, -0.02],
    WHITE,
  )
  box(
    root,
    "Rear overview camera",
    [0.07, 0.045, 0.048],
    [-0.11, TABLE + 0.365, -0.025],
    WHITE,
    0.008,
  )
  box(
    root,
    "Rear camera window",
    [0.054, 0.026, 0.003],
    [-0.11, TABLE + 0.365, 0.0005],
    DARK,
  )
  const rearLens = cylinder(
    root,
    "Overview camera lens",
    0.009,
    0.006,
    [-0.11, TABLE + 0.365, 0.005],
    METAL,
  )
  rearLens.rotation.x = Math.PI / 2

  // Every arm part and the wrist camera are children of this one translating carriage.
  const carriage = new Group()
  carriage.name = "Whole-arm Z carriage"
  root.add(carriage)
  box(carriage, "Carriage plate", [0.16, 0.18, 0.014], [0, 0.12, 0.127], METAL)
  for (const x of [-0.055, 0.055])
    for (const y of [0.06, 0.18]) {
      box(
        carriage,
        "Guide carriage block",
        [0.028, 0.04, 0.02],
        [x, y, 0.115],
        TEAL,
      )
    }
  box(carriage, "Z ball nut", [0.03, 0.032, 0.032], [0, 0.12, 0.108], BRASS)
  box(carriage, "Shoulder shelf", [0.11, 0.012, 0.12], [0, 0.098, 0.175], METAL)
  for (const x of [-0.045, 0.045]) {
    const brace = box(
      carriage,
      "Shoulder shelf diagonal brace",
      [0.008, 0.1, 0.014],
      [x, 0.1265, 0.1745],
      METAL,
    )
    brace.rotation.x = -0.958
  }
  cylinder(
    carriage,
    "Shoulder bearing",
    0.039,
    0.054,
    [0, 0.13, SHOULDER_FORWARD],
    DARK,
  )
  const shoulder = new Group()
  shoulder.name = "Shoulder and first link"
  shoulder.position.set(0, 0.13, SHOULDER_FORWARD)
  carriage.add(shoulder)
  box(
    shoulder,
    "First arm link",
    [0.056, 0.03, 0.215],
    [0, 0, ARM_LENGTH / 2],
    WHITE,
    0.012,
  )
  cylinder(shoulder, "Shoulder cover", 0.033, 0.018, [0, 0.023, 0], TEAL)
  const elbow = new Group()
  elbow.name = "Elbow and second link"
  elbow.position.set(0, 0.034, ARM_LENGTH)
  shoulder.add(elbow)
  cylinder(elbow, "Elbow bearing", 0.033, 0.048, [0, -0.016, 0], DARK)
  box(
    elbow,
    "Second arm link",
    [0.054, 0.03, 0.215],
    [0, 0, ARM_LENGTH / 2],
    WHITE,
    0.012,
  )
  cylinder(elbow, "Elbow cover", 0.032, 0.018, [0, 0.022, 0], TEAL)

  const wrist = new Group()
  wrist.name = "Wrist and fixed camera mount"
  carriage.add(wrist)
  cylinder(wrist, "Wrist yaw bearing", 0.03, 0.052, [0, 0.138, 0], DARK)
  box(wrist, "Fixed tool flange", [0.064, 0.008, 0.064], [0, 0.11, 0], METAL)
  for (const x of [-0.024, 0.024])
    cylinder(wrist, "Tool locating pin", 0.002, 0.016, [x, 0.105, 0], METAL)
  box(
    wrist,
    "Wrist camera bracket",
    [0.018, 0.006, 0.08],
    [0, 0.113, -0.05],
    DARK,
  )
  const camera = new Group()
  camera.name = "Wrist close-up camera"
  camera.position.set(0, 0.11, -0.075)
  camera.quaternion.setFromUnitVectors(
    new Vector3(0, 0, 1),
    new Vector3(0, -0.11, 0.075).normalize(),
  )
  wrist.add(camera)
  box(camera, "Wrist camera module", [0.026, 0.026, 0.018], [0, 0, 0], DARK)
  const lens = cylinder(
    camera,
    "Wrist camera lens",
    0.007,
    0.007,
    [0, 0, 0.012],
    METAL,
  )
  lens.rotation.x = Math.PI / 2
  box(
    wrist,
    "Keyed tool connector",
    [0.015, 0.02, 0.016],
    [-0.044, 0.107, 0.026],
    DARK,
  )

  // Manual tool cartridge: rigid fingers and guided screw-driven jaws.
  const tool = new Group()
  tool.name = "Removable screw gripper cartridge"
  wrist.add(tool)
  box(tool, "Removable tool flange", [0.064, 0.008, 0.064], [0, 0.102, 0], TEAL)
  for (const x of [-0.02, 0.02])
    for (const z of [-0.02, 0.02]) {
      cylinder(tool, "Captive tool bolt", 0.002, 0.02, [x, 0.102, z], METAL)
      cylinder(tool, "Tool bolt head", 0.0035, 0.004, [x, 0.089, z], DARK)
    }
  for (const z of [-0.022, 0.022])
    box(
      tool,
      "Rigid tool adapter cheek",
      [0.058, 0.031, 0.006],
      [0, 0.0825, z],
      TEAL,
    )
  for (const z of [-0.029, 0.029])
    box(tool, "Gripper frame side", [0.126, 0.032, 0.007], [0, 0.062, z], WHITE)
  for (const x of [-0.062, 0.062])
    box(
      tool,
      "Gripper end bearing support",
      [0.009, 0.032, 0.064],
      [x, 0.062, 0],
      WHITE,
    )
  for (const z of [-0.02, 0.02]) {
    const guide = cylinder(
      tool,
      "Steel jaw guide",
      0.003,
      0.122,
      [0, 0.062, z],
      METAL,
    )
    guide.rotation.z = Math.PI / 2
  }
  const jawScrew = new Group()
  jawScrew.name = "Opposed jaw screw reference"
  jawScrew.position.set(0, 0.062, 0)
  jawScrew.rotation.z = Math.PI / 2
  tool.add(jawScrew)
  cylinder(jawScrew, "Jaw screw root", 0.003, 0.118, [0, 0, 0], METAL)
  for (const side of [-1, 1])
    thread(
      jawScrew,
      side < 0 ? "LH screw section" : "RH screw section",
      0.0036,
      0.05,
      0.002,
      [0, side * 0.032, 0],
      side,
    )
  cylinder(jawScrew, "Screw centre coupling", 0.0055, 0.01, [0, 0, 0], TEAL)
  box(
    tool,
    "NEMA14 gripper motor",
    [0.034, 0.0352, 0.0352],
    [-0.087, 0.062, 0],
    DARK,
  )
  const gripperCoupling = cylinder(
    tool,
    "Gripper motor coupling",
    0.006,
    0.01,
    [-0.067, 0.062, 0],
    METAL,
  )
  gripperCoupling.rotation.z = Math.PI / 2
  const jaws = [-1, 1].map((side) => {
    const jaw = new Group()
    jaw.name = "Guided jaw and rigid finger"
    tool.add(jaw)
    box(jaw, "Jaw carriage", [0.012, 0.012, 0.052], [0, 0.062, 0], TEAL)
    box(jaw, "Jaw lead nut", [0.01, 0.013, 0.012], [0, 0.062, 0], BRASS)
    box(jaw, "Aluminium finger", [0.004, 0.06, 0.016], [0, 0.016, 0], METAL)
    box(
      jaw,
      "Replaceable compliant pad",
      [0.001, 0.016, 0.016],
      [-side * 0.0025, 0, 0],
      RUBBER,
    )
    return jaw
  })

  return {
    root,
    carriage,
    wrist,
    camera,
    tool,
    shoulder,
    elbow,
    wheels,
    update(sim: MotorLoadingSimulation) {
      root.position.set(...sim.position)
      root.rotation.y = sim.yaw
      for (const { tire, side } of wheels) {
        tire.quaternion.setFromAxisAngle(new Vector3(0, 0, 1), Math.PI / 2)
        tire.rotateY(-(side < 0 ? sim.wheelLeft : sim.wheelRight))
      }
      const local = root.worldToLocal(new Vector3(...sim.tool))
      const angles = solveArm(local.x, local.z - SHOULDER_FORWARD)
      carriage.position.y = local.y
      shoulder.rotation.y = angles.shoulder
      elbow.rotation.y = angles.elbow
      wrist.position.set(local.x, 0, local.z)
      wrist.rotation.y = sim.toolYaw
      screw.rotation.y = ((local.y - TABLE - 0.0404) / 0.004) * Math.PI * 2
      const fraction = Math.min(
        1,
        sim.actionSeconds / (sim.action?.seconds ?? 1),
      )
      const smooth = fraction * fraction * (3 - 2 * fraction)
      let opening = sim.held ? 0.0423 : 0.0443
      if (sim.action?.kind === "grip") opening = 0.0443 - 0.002 * smooth
      if (sim.action?.kind === "release") opening = 0.0423 + 0.002 * smooth
      jaws.forEach(
        (jaw, i) => (jaw.position.x = (i ? 1 : -1) * (opening / 2 + 0.003)),
      )
      jawScrew.quaternion.copy(
        new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), Math.PI / 2),
      )
      jawScrew.rotateY(((opening - 0.0423) / 0.004) * Math.PI * 2)
    },
  }
}
