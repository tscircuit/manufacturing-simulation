import {
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  LatheGeometry,
  Mesh,
  Path,
  Quaternion,
  Shape,
  Vector2,
  Vector3,
} from "three"
import { WORK_TABLE } from "lib/layout/station-layout"
import { createBoxMesh, createStandardMaterial } from "lib/scene/primitives"
import { NEMA17 } from "lib/models/nema17-motor"
import type { Point } from "./motor-loading"

export const CARRIER_POINTS: Point[] = [
  [-0.155, WORK_TABLE.topHeightM + 0.0404, 0.21],
  [-0.23, WORK_TABLE.topHeightM + 0.0404, 0.21],
  [-0.23, WORK_TABLE.topHeightM + 0.0404, 0.12],
]
export const PLATFORM_DECK_TOP = WORK_TABLE.topHeightM - 0.005
export const PLATFORM_THICKNESS = 0.004
const material = createStandardMaterial({ color: 0x197a70, roughness: 0.8 })
const dark = createStandardMaterial({ color: 0x263e46, roughness: 0.7 })
const metal = createStandardMaterial({
  color: 0x95a7af,
  metalness: 0.6,
  roughness: 0.4,
})
function block(
  root: Group,
  name: string,
  size: Point,
  position: Point,
  mat = material,
) {
  const mesh = createBoxMesh({ size, position, material: mat })
  mesh.name = name
  root.add(mesh)
  return mesh
}
function sheet(
  root: Group,
  name: string,
  points: [number, number][],
  holes: [number, number, number][],
  thickness: number,
  mat = metal,
) {
  const shape = new Shape()
  points.forEach(([x, y], i) => (i ? shape.lineTo(x, y) : shape.moveTo(x, y)))
  shape.closePath()
  for (const [x, y, r] of holes) {
    const hole = new Path()
    hole.absarc(x, y, r, 0, 2 * Math.PI, true)
    shape.holes.push(hole)
  }
  const mesh = new Mesh(
    new ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false }),
    mat,
  )
  mesh.name = name
  mesh.castShadow = mesh.receiveShadow = true
  root.add(mesh)
  return mesh
}
function cylinder(root: Group, name: string, r: number, h: number, at: Point) {
  const mesh = new Mesh(new CylinderGeometry(r, r, h, 12), dark)
  mesh.name = name
  mesh.position.set(...at)
  root.add(mesh)
  return mesh
}

export function createOrderPlatform(q: Quaternion, offset: Vector3) {
  const root = new Group()
  root.name = "Single-level mast-mounted carrying deck"
  const deck = PLATFORM_DECK_TOP
  const saddleHeight = CARRIER_POINTS[0][1] - NEMA17.faceSizeM / 2 - deck
  const saddleHoles: [number, number, number][] = []
  for (const p of CARRIER_POINTS)
    for (const x of [-0.025, 0.025])
      for (const z of [-0.027, 0.027])
        saddleHoles.push([p[0] + x, p[2] + z, 0.0017])
  const ribHoles: [number, number, number][] = []
  for (const z of [0.01, 0.07])
    for (const x of [-0.235, -0.115]) ribHoles.push([x, z + 0.013, 0.00275])
  // One continuous L-cut sheet: no stacked shelf, posts or floating sections.
  const deckMesh = sheet(
    root,
    "Continuous 4 mm aluminium carrying deck",
    [
      [-0.28, -0.14],
      [-0.073, -0.14],
      [-0.073, 0.135],
      [-0.02, 0.135],
      [-0.02, 0.255],
      [-0.28, 0.255],
    ],
    [
      ...saddleHoles,
      ...ribHoles.map(([x, z]): [number, number, number] => [x, z, 0.0052]),
    ],
    PLATFORM_THICKNESS,
  )
  // Shape XY becomes deck XZ; extrusion runs down from the deck top.
  deckMesh.rotation.x = Math.PI / 2
  deckMesh.position.y = deck

  // Flange meets the OUTER faces of both left mast profiles (x = -65 mm).
  // Four accessible M5 bolts enter the existing T-slots, never the Z rails.
  const mountHoles: [number, number, number][] = []
  for (const z of [0.01, 0.07])
    for (const y of [-0.035, -0.135]) mountHoles.push([-z, y, 0.00275])
  const flange = sheet(
    root,
    "Carrier flange against fixed 2020 mast",
    [
      [0, -0.16],
      [-0.08, -0.16],
      [-0.08, -0.004],
      [0, -0.004],
    ],
    mountHoles,
    0.008,
  )
  flange.rotation.y = Math.PI / 2
  flange.position.set(-0.073, deck, 0)
  for (const z of [0.01, 0.07]) {
    for (const y of [-0.035, -0.135]) {
      const head = cylinder(
        root,
        "Accessible M5 carrier bolt head",
        0.00425,
        0.005,
        [-0.0765, deck + y, z],
      )
      head.rotation.z = Math.PI / 2
      const washer = cylinder(root, "M5 carrier washer", 0.005, 0.001, [
        -0.0735,
        deck + y,
        z,
      ])
      washer.rotation.z = Math.PI / 2
      const shank = cylinder(root, "M5 carrier bolt shank", 0.0025, 0.014, [
        -0.067,
        deck + y,
        z,
      ])
      shank.rotation.z = Math.PI / 2
      block(
        root,
        "M5 carrier T-nut in mast slot",
        [0.004, 0.01, 0.006],
        [-0.061, deck + y, z],
        dark,
      )
    }
  }
  // Put ribs at the flange EDGES so every mast bolt is accessible between them.
  for (const [z, lipCenter] of [
    [0.002, 0.016],
    [0.078, 0.064],
  ]) {
    // Two triangular metal ribs carry the shelf into the flange. Horizontal
    // return lips bolt to the deck. Weld ribs/lips/flange as a removable bracket.
    const rib = sheet(
      root,
      "Welded triangular carrier rib",
      [
        [-0.073, -0.004],
        [-0.265, -0.004],
        [-0.073, -0.154],
      ],
      [],
      0.004,
    )
    rib.position.set(0, deck, z - 0.002)
    const lip = sheet(
      root,
      "Carrier rib return lip",
      [
        [-0.265, lipCenter - 0.012],
        [-0.073, lipCenter - 0.012],
        [-0.073, lipCenter + 0.012],
        [-0.265, lipCenter + 0.012],
      ],
      ribHoles.filter((h) => Math.abs(h[1] - lipCenter) < 1e-6),
      0.004,
    )
    lip.rotation.x = Math.PI / 2
    lip.position.y = deck - PLATFORM_THICKNESS
  }
  for (const [x, z] of ribHoles) {
    // Machined 90-degree countersinks keep the load surface flush beneath the mat.
    const collar = new Mesh(
      new LatheGeometry(
        [
          new Vector2(0.0052, 0),
          new Vector2(0.00275, -0.00245),
          new Vector2(0.00275, -0.004),
          new Vector2(0.0052, -0.004),
          new Vector2(0.0052, 0),
        ],
        24,
      ),
      metal,
    )
    collar.name = "Deck countersink wall"
    collar.position.set(x, deck, z)
    root.add(collar)
    const head = new Mesh(new CylinderGeometry(0.005, 0.0025, 0.0025, 24), dark)
    head.name = "Flush M5 deck retaining bolt head"
    head.position.set(x, deck - 0.00145, z)
    root.add(head)
    cylinder(root, "M5 deck retaining bolt shank", 0.0025, 0.0133, [
      x,
      deck - 0.00935,
      z,
    ])
    block(
      root,
      "M5 deck captive nut",
      [0.008, 0.004, 0.008],
      [x, deck - 0.01, z],
      dark,
    )
  }

  const seats = CARRIER_POINTS.map((p, i) => {
    const seat = new Group()
    seat.name = `Retained motor nest ${i + 1}`
    seat.position.copy(new Vector3(...p).sub(offset))
    seat.quaternion.copy(q)
    root.add(seat)
    // Base and lands touch the deck AND the horizontal motor end caps.
    const base = sheet(
      root,
      "Bolted motor saddle base",
      [
        [-0.0325, -0.033],
        [0.0325, -0.033],
        [0.0325, 0.033],
        [-0.0325, 0.033],
      ],
      [-0.025, 0.025].flatMap((x) =>
        [-0.027, 0.027].map((z): [number, number, number] => [x, z, 0.0017]),
      ),
      0.004,
      material,
    )
    base.rotation.x = Math.PI / 2
    base.position.set(p[0], deck + 0.004, p[2])
    for (const z of [-0.006, -0.032])
      block(
        root,
        "Printed saddle",
        [0.035, saddleHeight - 0.004, 0.01],
        [p[0], deck + (saddleHeight + 0.004) / 2, seat.position.z + z],
      )
    for (const x of [-0.025, 0.025])
      for (const z of [-0.027, 0.027]) {
        cylinder(root, "M3 saddle retaining bolt head", 0.00275, 0.003, [
          p[0] + x,
          deck + 0.0055,
          p[2] + z,
        ])
        cylinder(root, "M3 saddle retaining bolt shank", 0.0015, 0.012, [
          p[0] + x,
          deck - 0.002,
          p[2] + z,
        ])
        block(
          root,
          "M3 saddle locknut",
          [0.0055, 0.0024, 0.0055],
          [p[0] + x, deck - 0.0052, p[2] + z],
          dark,
        )
      }
    for (const side of [-1, 1])
      for (const end of [-1, 1]) {
        block(
          root,
          "Spring keeper stem",
          [0.004, 0.069, 0.006],
          [p[0] + side * 0.026, deck + 0.0345, p[2] + end * 0.02],
        )
        block(
          root,
          "Spring keeper lip",
          [0.008, 0.004, 0.006],
          [p[0] + side * 0.022, deck + 0.069, p[2] + end * 0.02],
        )
      }
    return seat
  })
  // Carton rests on a bonded liner on the SAME deck, behind the motor saddles.
  block(
    root,
    "Non-slip deck liner",
    [0.14, 0.001, 0.2],
    [-0.18, deck + 0.0005, -0.04],
  )
  const boxSeat = new Group()
  boxSeat.name = "Box resting directly on lined deck"
  boxSeat.position.set(-0.18, deck + 0.001, -0.04)
  boxSeat.rotation.y = -Math.PI / 2
  root.add(boxSeat)
  return { root, seats, boxSeat }
}
