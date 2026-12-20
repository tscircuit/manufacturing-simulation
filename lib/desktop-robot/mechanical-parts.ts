import {
  Shape,
  Path,
  ExtrudeGeometry,
  Mesh,
  MeshStandardMaterial,
  Group,
  CylinderGeometry,
  Matrix4,
} from "three"
const metal = new MeshStandardMaterial({
    color: 0x8fa1a8,
    metalness: 0.7,
    roughness: 0.4,
  }),
  plastic = new MeshStandardMaterial({ color: 0xe8ece8, roughness: 0.6 }),
  teal = new MeshStandardMaterial({
    color: 0x198f80,
    metalness: 0.35,
    roughness: 0.5,
  })
function hole(shape: Shape, x: number, y: number, r: number) {
  const h = new Path()
  h.absarc(x, y, r, 0, Math.PI * 2, true)
  shape.holes.push(h)
}
function rect(w: number, h: number) {
  const s = new Shape()
  s.moveTo(-w / 2, -h / 2)
  s.lineTo(w / 2, -h / 2)
  s.lineTo(w / 2, h / 2)
  s.lineTo(-w / 2, h / 2)
  s.closePath()
  return s
}
function boreRect(s: Shape, w: number, h: number) {
  const p = new Path()
  p.moveTo(-w / 2, -h / 2)
  p.lineTo(-w / 2, h / 2)
  p.lineTo(w / 2, h / 2)
  p.lineTo(w / 2, -h / 2)
  p.closePath()
  s.holes.push(p)
}
function mesh(s: Shape, depth: number, name: string, material = metal) {
  const m = new Mesh(
    new ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 24 }),
    material,
  )
  m.name = name
  m.castShadow = m.receiveShadow = true
  return m
}
export function rearBoardCap(size = 0.064) {
  const g = new Group()
  g.name = "Removable rear PCB cap (printed)"
  const wall = rect(size, size)
  boreRect(wall, size - 0.004, size - 0.004)
  const sides = mesh(wall, 0.0148, "PCB cap side walls", plastic)
  sides.position.z = -0.054
  g.add(sides)
  const lid = rect(size, size)
  for (const x of [-size / 2 + 0.004, size / 2 - 0.004])
    for (const y of [-size / 2 + 0.004, size / 2 - 0.004])
      hole(lid, x, y, 0.0017)
  const cover = mesh(
    lid,
    0.003,
    "PCB cap removable lid / four M3 holes",
    plastic,
  )
  cover.position.z = -0.057
  g.add(cover)
  return g
}
export function baseCover() {
  const g = new Group()
  g.name = "Enclosed USB-PD CM4 motherboard bay"
  const walls = rect(0.24, 0.18)
  boreRect(walls, 0.236, 0.176)
  const wall = mesh(walls, 0.053, "Base removable cover walls", plastic)
  wall.rotation.x = -Math.PI / 2
  wall.position.set(-0.045, 0.01, 0)
  g.add(wall)
  const lid = rect(0.24, 0.18)
  // Local lid centre is offset 45 mm from the yaw axis. Separate holes do not overlap.
  const opening = new Path()
  opening.moveTo(0.045 - 0.0214, -0.0214)
  opening.lineTo(0.045 - 0.0214, 0.0214)
  opening.lineTo(0.045 + 0.0214, 0.0214)
  opening.lineTo(0.045 + 0.0214, -0.0214)
  opening.closePath()
  lid.holes.push(opening)
  for (const x of [-0.03, 0.03])
    for (const z of [-0.03, 0.03]) hole(lid, x + 0.045, z, 0.0053)
  const top = mesh(
    lid,
    0.002,
    "Base lid with motor and four post clearances",
    plastic,
  )
  top.rotation.x = -Math.PI / 2
  top.position.set(-0.045, 0.063, 0)
  g.add(top)
  return g
}
export function linkCover(length: number) {
  const s = rect(0.034, 0.034)
  boreRect(s, 0.03, 0.03)
  const m = mesh(s, length, "Split printed wire shroud over 2020", plastic)
  return m
}
export function lever(name: string, topBore = 0.00505, fixed = false) {
  const s = new Shape()
  s.moveTo(-0.008, 0)
  s.lineTo(-0.008, -0.035)
  s.absarc(0, -0.035, 0.008, Math.PI, Math.PI * 2, false)
  s.lineTo(0.008, 0)
  s.absarc(0, 0, 0.008, 0, Math.PI, false)
  s.closePath()
  hole(s, 0, 0, topBore)
  hole(s, 0, -0.035, 0.00505)
  if (fixed) hole(s, 0, -0.02, 0.0017)
  const m = mesh(s, 0.006, name, teal)
  m.rotation.y = Math.PI / 2
  m.position.x = -0.051
  return m
}
export function tie(length: number, name: string) {
  const s = new Shape()
  s.moveTo(0, -0.006)
  s.lineTo(length, -0.006)
  s.absarc(length, 0, 0.006, -Math.PI / 2, Math.PI / 2, false)
  s.lineTo(0, 0.006)
  s.absarc(0, 0, 0.006, Math.PI / 2, Math.PI * 1.5, false)
  s.closePath()
  hole(s, 0, 0, 0.0031)
  hole(s, length, 0, 0.0031)
  const g = new Group()
  g.name = name
  const geom = new ExtrudeGeometry(s, {
    depth: 0.004,
    bevelEnabled: false,
    curveSegments: 16,
  })
  geom.applyMatrix4(new Matrix4().makeRotationY(-Math.PI / 2))
  geom.translate(0.002, 0, 0)
  const bar = new Mesh(geom, metal)
  g.add(bar)
  for (const z of [0, length]) {
    const pin = new Mesh(new CylinderGeometry(0.003, 0.003, 0.02, 20), metal)
    pin.rotation.z = Math.PI / 2
    pin.position.set(0.005, 0, z)
    pin.name = "Ø6 shouldered tie pivot"
    g.add(pin)
    const head = new Mesh(new CylinderGeometry(0.005, 0.005, 0.003, 20), metal)
    head.rotation.z = Math.PI / 2
    head.position.set(-0.0065, 0, z)
    head.name = "Pivot retaining head"
    g.add(head)
  }
  return g
}
export function wristFork() {
  const g = new Group()
  g.name = "Forearm 2020 end clamp and wrist pitch fork"
  const block = rect(0.06, 0.03)
  boreRect(block, 0.0202, 0.0202)
  const clamp = mesh(block, 0.03, "2020 wrist end clamp")
  clamp.position.z = -0.06
  g.add(clamp)
  const outline = new Shape()
  outline.moveTo(-0.055, 0)
  outline.lineTo(-0.012, 0)
  outline.absarc(0, 0, 0.012, Math.PI, Math.PI * 2, false)
  outline.absarc(0, 0, 0.012, 0, Math.PI / 2, false)
  outline.lineTo(0, 0.02)
  outline.lineTo(-0.055, 0.02)
  outline.closePath()
  hole(outline, 0, 0, 0.00505)
  for (const z of [-0.05, -0.035]) hole(outline, z, 0.01, 0.00225)
  for (const x of [-0.031, 0.037]) {
    const cheek = mesh(
      outline,
      0.006,
      "Wrist fixed fork cheek / bronze pivot pocket",
    )
    cheek.rotation.y = -Math.PI / 2
    cheek.position.x = x
    g.add(cheek)
  }
  return g
}
export function wristRotorCarrier() {
  const g = new Group()
  g.name = "Wrist pitch carrier and 5 mm shaft tool coupling"
  const plate = rect(0.042, 0.042)
  hole(plate, 0, 0, 0.01105)
  for (const x of [-0.0155, 0.0155])
    for (const z of [-0.0155, 0.0155]) hole(plate, x, z, 0.0017)
  const m = mesh(plate, 0.003, "Wrist NEMA17 registered front mounting plate")
  m.rotation.x = Math.PI / 2
  g.add(m)
  for (const x of [-0.026, 0.026]) {
    const ear = new Mesh(new CylinderGeometry(0.012, 0.012, 0.006, 24), teal)
    ear.rotation.z = Math.PI / 2
    ear.position.x = x
    ear.name = "Wrist rotating pitch ear"
    g.add(ear)
    const pin = new Mesh(
      new CylinderGeometry(0.004, 0.004, x < 0 ? 0.03 : 0.016, 24),
      metal,
    )
    pin.rotation.z = Math.PI / 2
    pin.position.x = x < 0 ? -0.039 : 0.033
    pin.name = "Ø8 wrist pitch stub"
    g.add(pin)
  }
  return g
}
export function wristToolHub() {
  const g = new Group()
  g.name = "Metal 5 mm clamping shaft hub and robot-side tool flange"
  const flange = rect(0.064, 0.064)
  hole(flange, 0, 0, 0.00251)
  for (const x of [-0.02, 0.02])
    for (const z of [-0.02, 0.02]) hole(flange, x, z, 0.0017)
  const p = mesh(flange, 0.004, "Robot-side tool flange")
  p.rotation.x = Math.PI / 2
  p.position.y = -0.02
  g.add(p)
  const hub = new Shape()
  hub.absarc(0, 0, 0.008, 0, Math.PI * 2, false)
  hole(hub, 0, 0, 0.00251)
  const h = mesh(hub, 0.016, "Ø5 metal shaft clamp (fastener/fit study)")
  h.rotation.x = Math.PI / 2
  h.position.y = -0.004
  g.add(h)
  const reg = new Shape()
  reg.absarc(0, 0, 0.01, 0, Math.PI * 2, false)
  hole(reg, 0, 0, 0.00251)
  const r = mesh(reg, 0.002, "Ø20 removable-tool locating register")
  r.rotation.x = Math.PI / 2
  r.position.y = -0.024
  g.add(r)
  return g
}

/** Bored, anti-rotation carriage; bushings and nut are separate nominal envelopes. */
export function jawCarriage() {
  const g = new Group()
  g.name = "Bored jaw carriage with captured TR8 nut and two guide bushes"
  const section = rect(0.056, 0.018)
  for (const z of [-0.02, 0.02]) hole(section, z, 0, 0.00405)
  const hex = new Path()
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3
    const x = 0.007044 * Math.cos(a),
      y = 0.007044 * Math.sin(a)
    if (i === 0) hex.moveTo(x, y)
    else hex.lineTo(x, y)
  }
  hex.closePath()
  section.holes.push(hex)
  const body = mesh(
    section,
    0.012,
    "Jaw carriage / two Ø8.1 bores and AF12.2 hex nut pocket",
    teal,
  )
  body.rotation.y = Math.PI / 2
  body.position.set(-0.006, -0.055, 0)
  g.add(body)
  for (const z of [-0.02, 0.02]) {
    const s = new Shape()
    s.absarc(0, 0, 0.004, 0, Math.PI * 2, false)
    hole(s, 0, 0, 0.003)
    const b = mesh(s, 0.012, "Ø6 / Ø8 guide bush")
    b.rotation.y = Math.PI / 2
    b.position.set(-0.006, -0.055, z)
    g.add(b)
  }
  const nut = new Shape()
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3,
      x = 0.006928 * Math.cos(a),
      y = 0.006928 * Math.sin(a)
    if (i === 0) nut.moveTo(x, y)
    else nut.lineTo(x, y)
  }
  nut.closePath()
  hole(nut, 0, 0, 0.0041)
  const n = mesh(nut, 0.012, "Captured AF12 TR8×2 nut / thread envelope")
  n.rotation.y = Math.PI / 2
  n.position.set(-0.006, -0.055, 0)
  g.add(n)
  for (const x of [-0.007, 0.006]) {
    const cap = rect(0.056, 0.018)
    hole(cap, 0, 0, 0.00425)
    for (const z of [-0.02, 0.02]) hole(cap, z, 0, 0.0032)
    for (const z of [-0.012, 0.012]) hole(cap, z, 0, 0.0017)
    const c = mesh(
      cap,
      0.001,
      "Carriage nut/bush retaining plate / two M3 holes",
    )
    c.rotation.y = Math.PI / 2
    c.position.set(x, -0.055, 0)
    g.add(c)
  }
  return g
}
