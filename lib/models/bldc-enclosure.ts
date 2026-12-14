import { BLDC_BOARD } from "lib/models/bldc-board-layout"
import {
  createBoxMesh,
  createCircleHole,
  createCylinderMesh,
  createExtrudedMesh,
  createRectangleShape,
  createStandardMaterial,
} from "lib/scene/primitives"
import {
  BLACK_PLASTIC_MATERIAL,
  STEEL_MATERIAL,
} from "lib/scene/shared-materials"
import { Group, Object3D, Path } from "three"

const MM = 0.001

/**
 * The printed case of the double-sided BLDC controller, from
 * rp2040-bldc-double-sided/enclosure/compact-dimensions.ts: 85.4 x 73.4 x
 * 28.6 mm, 107.4 mm over the two mounting flanges. Heights are above the
 * base's underside. Five printed parts: base, lid, screen door, SPEED knob and
 * five button caps.
 */
export const BLDC_CASE = {
  widthM: 0.0854,
  depthM: 0.0734,
  heightM: 0.0286,
  wallM: 0.0024,
  floorM: 0.0024,
  flangeReachM: 0.011,
  flangeThicknessM: 0.003,
  /** Where the bare board's resting plane sits once it is on its four posts. */
  boardSeatYM: 0.0055,
  pcbUndersideYM: 0.0082,
  /** The lid's lower edge, just above the base plate. */
  lidBottomYM: 0.00255,
  roofBottomYM: 0.0266,
  /** The glass lies in the roof opening; its underside is here. */
  glassBottomYM: 0.02635,
  doorBottomYM: 0.02625,
  doorThicknessM: 0.00235,
  /** Button caps hang in the lid's guides; their lower end is here. */
  capBottomYM: 0.0163,
  capHeightM: 0.014,
  knobBottomYM: 0.024,
  knobHeightM: 0.0122,
} as const

const CASE_MATERIAL = createStandardMaterial({
  color: 0x3f444c,
  roughness: 0.65,
})
const CAP_MATERIAL = createStandardMaterial({ color: 0xd8d9d6, roughness: 0.6 })
const BRASS_MATERIAL = createStandardMaterial({
  color: 0xc8a24a,
  metalness: 0.7,
  roughness: 0.35,
})

/** The five captive button caps, in board millimetres: UP, DOWN, OK, BACK, then ARM. */
export const BLDC_CAP_BUTTONS_MM: Array<{ xMm: number; yMm: number }> = [
  ...BLDC_BOARD.navButtonsMm.xMm.map((xMm) => ({
    xMm,
    yMm: BLDC_BOARD.navButtonsMm.yMm,
  })),
  BLDC_BOARD.armButtonMm,
]
/** The door's opening in the roof and the glass under it, in board millimetres. */
const DOOR_MM = { x0Mm: -22.7, x1Mm: 22.5, y0Mm: -18.9, y1Mm: 12.4 }
const GLASS_CENTER_MM = { xMm: 0, yMm: -2.9 }
/** The four M2 case screws come up through the base into the lid's corner posts. */
export const BLDC_CASE_BOLTS_MM: Array<[number, number]> = [
  [-39.3, -33.3],
  [39.3, -33.3],
  [-39.3, 33.3],
  [39.3, 33.3],
]
/** The two M2 screws that hold the screen door, in board millimetres. */
export const BLDC_DOOR_SCREWS_MM: Array<[number, number]> = [
  [-31.8, 9.4],
  [31.3, -17.35],
]

/** Base plate with its mounting flanges and the four board posts. Origin: centre of its underside. */
export interface BldcCaseBase {
  group: Group
  /** Where the bare board's origin goes when it sits on the posts. */
  boardSeat: Object3D
}

/** The lid: walls and roof. Origin is the base's, so a closed lid sits at the base's origin. */
export interface BldcCaseLid {
  group: Group
  /** Where the glass's underside centre goes. */
  screenSeat: Object3D
  /** Where the screen door's underside centre goes. */
  doorSeat: Object3D
  /** Where each button cap's lower end goes: UP, DOWN, OK, BACK, ARM. */
  capSeats: Object3D[]
}

export function createBldcCaseBase(): BldcCaseBase {
  const group = new Group()
  const { widthM, depthM, floorM, flangeReachM, flangeThicknessM } = BLDC_CASE
  group.add(
    createBoxMesh({
      size: [widthM, floorM, depthM],
      material: CASE_MATERIAL,
      position: [0, floorM / 2, 0],
    }),
  )
  // A flange at each end, with two 4.5 mm holes for M4 screws.
  for (const sideX of [-1, 1]) {
    const flange = createRectangleShape({
      widthM: flangeReachM,
      depthM: depthM - 0.012,
    })
    for (const holeZ of [-0.026, 0.026])
      flange.holes.push(createCircleHole({ x: 0, y: holeZ, radiusM: 0.00225 }))
    const mesh = createExtrudedMesh({
      shape: flange,
      depthM: flangeThicknessM,
      material: CASE_MATERIAL,
    })
    mesh.position.x = sideX * (widthM / 2 + flangeReachM / 2)
    group.add(mesh)
  }
  // Four posts with M3 brass inserts; the board's corners rest on them.
  const postHeightM = BLDC_CASE.pcbUndersideYM - floorM
  const hole = BLDC_BOARD.mountingHoleOffsetMm
  for (const xSign of [-1, 1])
    for (const zSign of [-1, 1]) {
      const position: [number, number, number] = [
        xSign * hole.xMm * MM,
        floorM + postHeightM / 2,
        zSign * hole.yMm * MM,
      ]
      group.add(
        createCylinderMesh({
          radiusTopM: 0.0035,
          radiusBottomM: 0.0035,
          heightM: postHeightM,
          material: CASE_MATERIAL,
          position,
        }),
        createCylinderMesh({
          radiusTopM: 0.0023,
          radiusBottomM: 0.0023,
          heightM: 0.0002,
          material: BRASS_MATERIAL,
          position: [position[0], BLDC_CASE.pcbUndersideYM, position[2]],
        }),
      )
    }
  const boardSeat = new Object3D()
  boardSeat.position.y = BLDC_CASE.boardSeatYM
  group.add(boardSeat)
  return { group, boardSeat }
}

/** A wall as up to four boxes around one opening; `along` runs along the wall. */
function addWall(params: {
  group: Group
  /** Wall centre, and which horizontal axis it runs along. */
  axis: "x" | "z"
  centerM: number
  lengthM: number
  gap?: { fromM: number; toM: number; bottomYM: number; topYM: number }
}): void {
  const { group, axis, centerM, lengthM, gap } = params
  const bottomYM = BLDC_CASE.lidBottomYM
  const topYM = BLDC_CASE.roofBottomYM
  const pieces: Array<{ from: number; to: number; y0: number; y1: number }> =
    gap
      ? [
          { from: -lengthM / 2, to: gap.fromM, y0: bottomYM, y1: topYM },
          { from: gap.toM, to: lengthM / 2, y0: bottomYM, y1: topYM },
          { from: gap.fromM, to: gap.toM, y0: bottomYM, y1: gap.bottomYM },
          { from: gap.fromM, to: gap.toM, y0: gap.topYM, y1: topYM },
        ]
      : [{ from: -lengthM / 2, to: lengthM / 2, y0: bottomYM, y1: topYM }]
  for (const piece of pieces) {
    const along = piece.to - piece.from
    const tall = piece.y1 - piece.y0
    if (along <= 0.0001 || tall <= 0.0001) continue
    const middle = (piece.from + piece.to) / 2
    group.add(
      createBoxMesh({
        size:
          axis === "x"
            ? [along, tall, BLDC_CASE.wallM]
            : [BLDC_CASE.wallM, tall, along],
        material: CASE_MATERIAL,
        position:
          axis === "x"
            ? [middle, piece.y0 + tall / 2, centerM]
            : [centerM, piece.y0 + tall / 2, middle],
      }),
    )
  }
}

export function createBldcCaseLid(): BldcCaseLid {
  const group = new Group()
  const { widthM, depthM, wallM, heightM, roofBottomYM } = BLDC_CASE
  const pcbTopYM = BLDC_CASE.pcbUndersideYM + BLDC_BOARD.thicknessMm * MM
  // Left wall: one opening for the two USB-C sockets.
  addWall({
    group,
    axis: "z",
    centerM: -(widthM / 2 - wallM / 2),
    lengthM: depthM,
    gap: {
      fromM: -0.0245,
      toM: 0.001,
      bottomYM: pcbTopYM - 0.0005,
      topYM: pcbTopYM + 0.008,
    },
  })
  // Right wall: the slot for the POWER lever.
  addWall({
    group,
    axis: "z",
    centerM: widthM / 2 - wallM / 2,
    lengthM: depthM,
    gap: {
      fromM: 0.0145,
      toM: 0.0225,
      bottomYM: pcbTopYM + 0.0012,
      topYM: pcbTopYM + 0.0042,
    },
  })
  // Rear wall: the encoder plug's notch and the three motor sockets.
  addWall({
    group,
    axis: "x",
    centerM: -(depthM / 2 - wallM / 2),
    lengthM: widthM - 2 * wallM,
    gap: {
      fromM: -0.0315,
      toM: 0.0295,
      bottomYM: pcbTopYM - 0.0005,
      topYM: pcbTopYM + 0.0105,
    },
  })
  addWall({
    group,
    axis: "x",
    centerM: depthM / 2 - wallM / 2,
    lengthM: widthM - 2 * wallM,
  })
  // Roof: the screen door's opening, the knob, five buttons and the status light.
  const roof = createRectangleShape({ widthM, depthM })
  const door = new Path()
  door.moveTo(DOOR_MM.x0Mm * MM, DOOR_MM.y0Mm * MM)
  door.lineTo(DOOR_MM.x0Mm * MM, DOOR_MM.y1Mm * MM)
  door.lineTo(DOOR_MM.x1Mm * MM, DOOR_MM.y1Mm * MM)
  door.lineTo(DOOR_MM.x1Mm * MM, DOOR_MM.y0Mm * MM)
  door.closePath()
  roof.holes.push(
    door,
    createCircleHole({
      x: BLDC_BOARD.knobShaftMm.xMm * MM,
      y: BLDC_BOARD.knobShaftMm.yMm * MM,
      radiusM: 0.00415,
    }),
    createCircleHole({
      x: (BLDC_BOARD.statusLedMm.xMm - 0.3) * MM,
      y: BLDC_BOARD.statusLedMm.yMm * MM,
      radiusM: 0.0012,
    }),
    ...BLDC_CAP_BUTTONS_MM.map((button) =>
      createCircleHole({
        x: button.xMm * MM,
        y: button.yMm * MM,
        radiusM: 0.0033,
      }),
    ),
  )
  group.add(
    createExtrudedMesh({
      shape: roof,
      depthM: heightM - roofBottomYM,
      material: CASE_MATERIAL,
      baseYM: roofBottomYM,
    }),
  )
  // Corner posts with the M2 inserts for the case screws.
  for (const [xMm, yMm] of BLDC_CASE_BOLTS_MM)
    group.add(
      createCylinderMesh({
        radiusTopM: 0.0034,
        radiusBottomM: 0.0034,
        heightM: 0.00525,
        material: CASE_MATERIAL,
        position: [xMm * MM, 0.00518, -yMm * MM],
      }),
    )
  const screenSeat = new Object3D()
  screenSeat.position.set(
    GLASS_CENTER_MM.xMm * MM,
    BLDC_CASE.glassBottomYM,
    -GLASS_CENTER_MM.yMm * MM,
  )
  const doorSeat = new Object3D()
  doorSeat.position.set(
    ((DOOR_MM.x0Mm + DOOR_MM.x1Mm) / 2) * MM,
    BLDC_CASE.doorBottomYM,
    (-(DOOR_MM.y0Mm + DOOR_MM.y1Mm) / 2) * MM,
  )
  const capSeats = BLDC_CAP_BUTTONS_MM.map((button) => {
    const seat = new Object3D()
    seat.position.set(button.xMm * MM, BLDC_CASE.capBottomYM, -button.yMm * MM)
    return seat
  })
  group.add(screenSeat, doorSeat, ...capSeats)
  return { group, screenSeat, doorSeat, capSeats }
}

/**
 * The removable screen door: a frame around the display window with a screw
 * tab at two opposite corners. Origin: centre of its underside.
 */
export function createBldcScreenDoor(): Group {
  const group = new Group()
  const widthM = (DOOR_MM.x1Mm - DOOR_MM.x0Mm) * MM
  const depthM = (DOOR_MM.y1Mm - DOOR_MM.y0Mm) * MM
  const frame = createRectangleShape({ widthM, depthM })
  const window = new Path()
  // The window shows the 35.05 x 17.52 mm active area.
  const halfW = 0.0178
  const halfD = 0.009
  const windowCenterY = 0.0021
  window.moveTo(-halfW, windowCenterY - halfD)
  window.lineTo(-halfW, windowCenterY + halfD)
  window.lineTo(halfW, windowCenterY + halfD)
  window.lineTo(halfW, windowCenterY - halfD)
  window.closePath()
  frame.holes.push(window)
  group.add(
    createExtrudedMesh({
      shape: frame,
      depthM: BLDC_CASE.doorThicknessM,
      material: CASE_MATERIAL,
    }),
  )
  const centerXMm = (DOOR_MM.x0Mm + DOOR_MM.x1Mm) / 2
  const centerYMm = (DOOR_MM.y0Mm + DOOR_MM.y1Mm) / 2
  for (const [xMm, yMm] of BLDC_DOOR_SCREWS_MM) {
    const x = (xMm - centerXMm) * MM
    const z = -(yMm - centerYMm) * MM
    group.add(
      createBoxMesh({
        size: [0.0132, 0.001, 0.0068],
        material: CASE_MATERIAL,
        position: [x + Math.sign(x) * -0.0032, 0.00185, z],
      }),
    )
  }
  return group
}

/** The push-on SPEED knob: a ribbed cap on a stem. Origin: lower end of the stem. */
export function createBldcSpeedKnob(): Group {
  const group = new Group()
  group.add(
    createCylinderMesh({
      radiusTopM: 0.00375,
      radiusBottomM: 0.00375,
      heightM: 0.0051,
      material: BLACK_PLASTIC_MATERIAL,
      position: [0, 0.00255, 0],
    }),
    createCylinderMesh({
      radiusTopM: 0.0062,
      radiusBottomM: 0.0065,
      heightM: 0.0071,
      material: BLACK_PLASTIC_MATERIAL,
      position: [0, 0.00865, 0],
      radialSegments: 24,
    }),
    // The white pointer line on top.
    createBoxMesh({
      size: [0.0009, 0.0003, 0.005],
      material: CAP_MATERIAL,
      position: [0, 0.0123, -0.003],
    }),
  )
  return group
}

/** A captive button cap: a flange that the lid holds down, and the stem you press. Origin: its lower end. */
export function createBldcButtonCap(): Group {
  const group = new Group()
  group.add(
    createCylinderMesh({
      radiusTopM: 0.0016,
      radiusBottomM: 0.0016,
      heightM: 0.009,
      material: CAP_MATERIAL,
      position: [0, 0.0045, 0],
      radialSegments: 12,
    }),
    createCylinderMesh({
      radiusTopM: 0.0038,
      radiusBottomM: 0.0038,
      heightM: 0.0008,
      material: CAP_MATERIAL,
      position: [0, 0.0094, 0],
    }),
    createCylinderMesh({
      radiusTopM: 0.003,
      radiusBottomM: 0.003,
      heightM: 0.0042,
      material: CAP_MATERIAL,
      position: [0, 0.0119, 0],
    }),
  )
  return group
}

/** An M2 x 4 pan-head screw. Origin under the head; the shank runs down -Y. */
export function createM2Screw(): Group {
  const group = new Group()
  group.add(
    createCylinderMesh({
      radiusTopM: 0.0019,
      radiusBottomM: 0.0019,
      heightM: 0.0013,
      material: STEEL_MATERIAL,
      position: [0, 0.00065, 0],
      radialSegments: 12,
    }),
    createCylinderMesh({
      radiusTopM: 0.001,
      radiusBottomM: 0.001,
      heightM: 0.004,
      material: STEEL_MATERIAL,
      position: [0, -0.002, 0],
      radialSegments: 8,
    }),
  )
  return group
}
