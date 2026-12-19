import {
  Group,
  Mesh,
  MeshStandardMaterial,
  CylinderGeometry,
  CatmullRomCurve3,
  TubeGeometry,
  Vector3,
  Shape,
  Path,
  ExtrudeGeometry,
  type Object3D,
} from "three"
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js"
import { DESKTOP_ARM, solveDesktopArm } from "./kinematics"
import {
  cloneCad,
  createCadDrive,
  loadDesktopCadAssets,
  type DesktopCadAssets,
} from "./cad-assets"
import type { RobotMotionState } from "lib/robot-assistance/robot-model"
import type { Point } from "lib/robot-assistance/motor-loading"
const white = new MeshStandardMaterial({ color: 0xe8ece8, roughness: 0.5 }),
  dark = new MeshStandardMaterial({ color: 0x24353d, roughness: 0.6 }),
  teal = new MeshStandardMaterial({ color: 0x008e80, roughness: 0.5 }),
  steel = new MeshStandardMaterial({
    color: 0xa1aeb4,
    metalness: 0.6,
    roughness: 0.4,
  })
export const TOOL_INTERFACE = {
  boltSquareMm: 40,
  boltDiameterMm: 3.4,
  registerDiameterMm: 20,
  manualChange: true,
} as const
function box(p: Object3D, name: string, size: Point, at: Point, mat = white) {
  const m = new Mesh(
    new RoundedBoxGeometry(
      ...size,
      2,
      Math.min(0.004, ...size.map((s) => s / 4)),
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
function beam(
  p: Object3D,
  name: string,
  a: Vector3,
  b: Vector3,
  width = 0.008,
  mat = dark,
) {
  const m = box(p, name, [width, width, a.distanceTo(b)], [0, 0, 0], mat)
  m.position.copy(a).lerp(b, 0.5)
  m.quaternion.setFromUnitVectors(
    new Vector3(0, 0, 1),
    b.clone().sub(a).normalize(),
  )
  return m
}
function axialPlate(
  p: Object3D,
  name: string,
  outer: number,
  inner: number,
  depth: number,
  z: number,
  holes: { x: number; y: number; r: number }[] = [],
  mat = white,
) {
  const s = new Shape()
  s.absarc(0, 0, outer, 0, Math.PI * 2, false)
  for (const { x, y, r } of [{ x: 0, y: 0, r: inner }, ...holes])
    if (r) {
      const h = new Path()
      h.absarc(x, y, r, 0, Math.PI * 2, true)
      s.holes.push(h)
    }
  const m = new Mesh(
    new ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 32 }),
    mat,
  )
  m.name = name
  m.position.z = z
  p.add(m)
  return m
}
function camera(p: Object3D, name: string, at: Point, target: Point) {
  const g = new Group()
  g.name = name
  g.position.set(...at)
  g.quaternion.setFromUnitVectors(
    new Vector3(0, 0, 1),
    new Vector3(...target).sub(g.position).normalize(),
  )
  p.add(g)
  box(
    g,
    "Camera shroud (device envelope)",
    [0.027, 0.02, 0.025],
    [0, 0, 0],
    dark,
  )
  const lens = cylinder(
    g,
    "Protected camera lens",
    0.006,
    0.004,
    [0, 0, 0.015],
    steel,
  )
  lens.rotation.x = Math.PI / 2
  g.userData = { aim: target, calibrated: false }
  return g
}
/** Same opposed screw + guided paddle-jaw concept as the mobile robot; 144 mm frame. */
function claw(parent: Object3D, covers: Object3D[]) {
  const mount = new Group()
  mount.name = "Replaceable tool cartridge · 4 M3 / 40 mm square + Ø20 register"
  mount.userData = { interface: TOOL_INTERFACE }
  parent.add(mount)
  const flange = new Group()
  flange.position.y = -0.024
  flange.rotation.x = Math.PI / 2
  mount.add(flange)
  axialPlate(
    flange,
    "Tool mounting plate with real through holes",
    0.034,
    0.01,
    0.008,
    0,
    [-1, 1].flatMap((x) =>
      [-1, 1].map((y) => ({ x: x * 0.02, y: y * 0.02, r: 0.0017 })),
    ),
    teal,
  )
  for (const x of [-0.02, 0.02])
    for (const z of [-0.02, 0.02])
      cylinder(
        mount,
        "Accessible captive M3 tool bolt",
        0.0028,
        0.014,
        [x, -0.027, z],
        steel,
      )
  for (const z of [-0.026, 0.026])
    box(
      mount,
      "Tool adapter cheek",
      [0.062, 0.026, 0.006],
      [0, -0.041, z],
      teal,
    )
  for (const z of [-0.029, 0.029])
    box(mount, "Claw frame side", [0.144, 0.032, 0.006], [0, -0.055, z])
  for (const x of [-0.069, 0.069])
    box(mount, "End bearing support", [0.006, 0.032, 0.064], [x, -0.055, 0])
  for (const z of [-0.02, 0.02]) {
    const guide = cylinder(
      mount,
      "Steel jaw guide",
      0.003,
      0.136,
      [0, -0.055, z],
      steel,
    )
    guide.rotation.z = Math.PI / 2
  }
  const screw = new Group()
  screw.name = "Opposed LH / RH threaded rod"
  screw.position.y = -0.055
  mount.add(screw)
  cylinder(screw, "Screw root", 0.003, 0.136, [0, 0, 0], steel).rotation.z =
    Math.PI / 2
  for (const sign of [-1, 1]) {
    const points = []
    for (let i = 0; i <= 480; i++) {
      const t = i / 480,
        angle = ((t * 0.06) / 0.002) * Math.PI * 2 * sign
      points.push(
        new Vector3(
          sign * (0.005 + t * 0.06),
          0.0036 * Math.cos(angle),
          0.0036 * Math.sin(angle),
        ),
      )
    }
    const helix = new Mesh(
      new TubeGeometry(new CatmullRomCurve3(points), 480, 0.0004, 4, false),
      steel,
    )
    helix.name = sign < 0 ? "LH 2 mm lead" : "RH 2 mm lead"
    screw.add(helix)
  }
  const jaws = [-1, 1].map((side) => {
    const g = new Group()
    g.name = "Guided replaceable paddle jaw"
    mount.add(g)
    box(g, "Jaw carriage", [0.012, 0.014, 0.052], [0, -0.055, 0], teal)
    cylinder(
      g,
      "Moving lead nut",
      0.005,
      0.01,
      [0, -0.055, 0],
      teal,
    ).rotation.z = Math.PI / 2
    box(
      g,
      "Rigid replaceable finger stem",
      [0.004, 0.064, 0.016],
      [-side * 0.003, -0.091, 0],
      steel,
    )
    box(
      g,
      "Paddle backing",
      [0.004, 0.02, 0.028],
      [-side * 0.003, -DESKTOP_ARM.toolDrop, 0],
      steel,
    )
    box(
      g,
      "Replaceable compliant contact pad",
      [0.002, 0.02, 0.028],
      [-side * 0.006, -DESKTOP_ARM.toolDrop, 0],
      dark,
    )
    return g
  })
  const motorCover = box(
    mount,
    "Enclosed jaw motor and rear PCB cover",
    [0.058, 0.055, 0.055],
    [-0.105, -0.055, 0],
  )
  covers.push(motorCover)
  const tcp = new Group()
  tcp.name = "Jaw pad TCP"
  tcp.position.y = -DESKTOP_ARM.toolDrop
  parent.add(tcp)
  const stripper = new Group()
  stripper.name = "Passive foam stripper · 32 mm stroke"
  mount.add(stripper)
  for (const x of [-0.05, 0.05]) {
    box(
      stripper,
      "TPU hold-down foot",
      [0.012, 0.003, 0.012],
      [x, -DESKTOP_ARM.toolDrop + 0.0205, 0.024],
      teal,
    )
    box(
      stripper,
      "Stripper foot bridge",
      [0.008, 0.005, 0.025],
      [x, -DESKTOP_ARM.toolDrop + 0.024, 0.034],
      teal,
    )
    cylinder(
      stripper,
      "Spring-loaded stripper guide",
      0.0025,
      0.052,
      [x, -DESKTOP_ARM.toolDrop + 0.048, 0.043],
      steel,
    )
    box(
      mount,
      "Connected stripper guide support",
      [0.012, 0.016, 0.027],
      [x, -0.055, 0.038],
    )
  }
  return { mount, jaws, screw, stripper }
}
export function makeDesktopRobot(
  parent: Object3D,
  provided?: DesktopCadAssets,
) {
  const root = new Group()
  root.name = "Desktop NEMA17 / CG58 robot"
  parent.add(root)
  const covers: Object3D[] = []
  let inspect = false
  let motherboard: Group | undefined
  box(
    root,
    "Fixed desktop mounting plate",
    [0.2, 0.01, 0.16],
    [0, 0.005, 0],
    dark,
  )
  covers.push(
    box(
      root,
      "Enclosed USB-PD CM4 motherboard bay",
      [0.2, 0.055, 0.16],
      [0, 0.0375, 0],
    ),
  )
  const yaw = new Group()
  yaw.position.y = DESKTOP_ARM.shoulderHeight
  root.add(yaw)
  const upper = new Group()
  yaw.add(upper)
  box(
    upper,
    "Upper arm",
    [0.047, 0.035, DESKTOP_ARM.upper],
    [0, 0, DESKTOP_ARM.upper / 2],
  )
  const elbow = new Group()
  elbow.position.z = DESKTOP_ARM.upper
  upper.add(elbow)
  const fore = new Group()
  elbow.add(fore)
  box(
    fore,
    "Forearm",
    [0.047, 0.035, DESKTOP_ARM.fore - 0.055],
    [0, 0, (DESKTOP_ARM.fore - 0.055) / 2],
  )
  for (const x of [-0.034, 0.034])
    box(
      fore,
      "Fork around coaxial wrist motor",
      [0.012, 0.035, 0.065],
      [x, 0, DESKTOP_ARM.fore - 0.0225],
    )
  const wrist = new Group()
  wrist.position.z = DESKTOP_ARM.fore
  fore.add(wrist)
  const spin = new Group()
  wrist.add(spin)
  const tool = claw(spin, covers)
  const wristCover = box(
    wrist,
    "Coaxial wrist motor and PCB service cover",
    [0.064, 0.057, 0.064],
    [0, 0.026, 0],
  )
  covers.push(wristCover)
  // Camera remains on the robot side of the interchangeable tool interface.
  beam(
    wrist,
    "Connected wrist camera bracket",
    new Vector3(0.034, 0.015, 0.01),
    new Vector3(0.055, 0.015, 0.09),
    0.01,
    teal,
  )
  camera(
    wrist,
    "Wrist camera aimed between the jaw pads",
    [0.055, 0.015, 0.09],
    [0, -DESKTOP_ARM.toolDrop, 0],
  )
  box(
    root,
    "Overview camera mast foot",
    [0.036, 0.008, 0.055],
    [0.08, 0.069, -0.09],
    teal,
  )
  box(
    root,
    "Fixed overview camera mast",
    [0.014, 0.3, 0.014],
    [0.095, 0.215, -0.105],
    dark,
  )
  camera(
    root,
    "Fixed overview camera aimed at workcell",
    [0.095, 0.375, -0.105],
    [0, 0.08, 0.18],
  )
  const ties = [0, 1].map((i) =>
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
  const drives: ReturnType<typeof createCadDrive>[] = []
  function driveCover(frame: Group, name: string, geared: boolean) {
    covers.push(
      axialPlate(
        frame,
        `${name}: protective sleeve`,
        0.038,
        0.035,
        geared ? 0.081 : 0.054,
        -0.054,
      ),
    )
    covers.push(
      axialPlate(frame, `${name}: rear service cap`, 0.038, 0, 0.002, -0.056),
    )
  }
  function attach(assets: DesktopCadAssets) {
    motherboard = cloneCad(
      assets.motherboard,
      "Actual USB-PD CM4 motherboard CAD",
    )
    motherboard.position.set(0, 0.017, 0)
    root.add(motherboard)
    // Stationary yaw cartridge ends at y=.145; shoulder centre is 45 mm higher.
    const j1 = createCadDrive(assets, "J1 yaw", true)
    j1.root.rotation.x = -Math.PI / 2
    j1.root.position.y = 0.105
    root.add(j1.root)
    driveCover(j1.root, "J1", true)
    drives.push(j1)
    cylinder(
      yaw,
      "Rotating yaw-to-shoulder riser",
      0.025,
      0.045,
      [0, -0.0225, 0],
      teal,
    )
    for (const [frame, name] of [
      [yaw, "J2 shoulder"],
      [elbow, "J3 elbow"],
    ] as const) {
      const d = createCadDrive(assets, name, true)
      d.root.rotation.y = -Math.PI / 2
      d.root.position.x = 0.0715
      frame.add(d.root)
      driveCover(d.root, name, true)
      drives.push(d)
      // Fixed reaction path to the parent link, behind the moving arm plane.
      box(
        frame,
        `${name}: fixed reaction bracket concept`,
        [0.084, 0.016, 0.02],
        [0.042, 0, -0.035],
        teal,
      )
      const band = new Group()
      band.position.x = 0.0555
      band.rotation.y = Math.PI / 2
      frame.add(band)
      axialPlate(
        band,
        `${name}: reaction clamp concept`,
        0.034,
        0.0295,
        0.008,
        0,
        [],
        teal,
      )
      // Ø32 PCD output holes match the actual imported CG58 output flange.
      const adapter = new Group()
      adapter.position.x = 0.0315
      adapter.rotation.y = -Math.PI / 2
      frame.add(adapter)
      axialPlate(
        adapter,
        `${name}: arm output adapter`,
        0.026,
        0.0058,
        0.008,
        0,
        [0, 1, 2, 3].map((k) => ({
          x: 0.016 * Math.cos(Math.PI / 4 + (k * Math.PI) / 2),
          y: 0.016 * Math.sin(Math.PI / 4 + (k * Math.PI) / 2),
          r: 0.002,
        })),
        teal,
      )
    }
    const j4 = createCadDrive(assets, "J4 wrist", false)
    j4.root.rotation.x = Math.PI / 2
    wrist.add(j4.root)
    drives.push(j4)
    const jaw = createCadDrive(assets, "Jaw threaded rod motor", false)
    jaw.root.rotation.y = Math.PI / 2
    jaw.root.position.set(-0.078, -0.055, 0)
    tool.mount.add(jaw.root)
    drives.push(jaw)
    setInspect(inspect)
  }
  function setInspect(value: boolean) {
    inspect = value
    if (motherboard) motherboard.visible = value
    for (const c of covers) c.visible = !value
    for (const d of drives) d.setInspect(value)
  }
  const ready = provided
    ? (attach(provided), Promise.resolve())
    : loadDesktopCadAssets().then(attach)
  // Tests may drive the kinematic frame before CAD has loaded; the runtime gates production animation on ready.
  return {
    root,
    ready,
    drives,
    setInspect,
    update(state: RobotMotionState) {
      root.position.set(...state.position)
      root.rotation.y = state.yaw
      const pose = solveDesktopArm(
        root.worldToLocal(new Vector3(...state.tool)).toArray() as Point,
      )
      yaw.rotation.y = pose.yaw
      upper.rotation.x = -pose.shoulder
      fore.rotation.x = -pose.elbow
      wrist.rotation.x = -pose.level
      const e = new Vector3(
        0,
        DESKTOP_ARM.upper * Math.sin(pose.shoulder),
        DESKTOP_ARM.upper * Math.cos(pose.shoulder),
      )
      const w = e
        .clone()
        .add(
          new Vector3(
            0,
            DESKTOP_ARM.fore * Math.sin(pose.shoulder + pose.elbow),
            DESKTOP_ARM.fore * Math.cos(pose.shoulder + pose.elbow),
          ),
        )
      const anchors = [new Vector3(), e, w]
      ties.forEach((bar, i) => {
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
      tool.stripper.position.y = -(state.stripperStrokeM ?? 0)
      const opening = state.jawOpening ?? 0.064
      tool.jaws.forEach(
        (g, i) => (g.position.x = (i ? 1 : -1) * (opening / 2 + 0.007)),
      )
      tool.screw.rotation.x = ((opening - 0.0423) / 0.004) * Math.PI * 2
      drives[0]?.update(pose.yaw)
      drives[1]?.update(pose.shoulder)
      drives[2]?.update(pose.elbow)
    },
  }
}
