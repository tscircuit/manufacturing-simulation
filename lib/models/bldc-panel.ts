import { BLDC_PANEL } from "lib/models/bldc-board-layout"
import {
  BLDC_PCB,
  BLDC_SOLDER_MASK_MATERIAL,
  type BldcControllerPcb,
  type BldcEncoderBoard,
  createBldcControllerPcb,
  createBldcEncoderBoard,
} from "lib/models/bldc-controller-pcb"
import { createBoxMesh, createCylinderMesh } from "lib/scene/primitives"
import { DARK_METAL_MATERIAL } from "lib/scene/shared-materials"
import { Group } from "three"

const MM = 0.001

export const BLDC_PANEL_SIZE = {
  /** 72 mm of board plus a 5 mm rail on each side. */
  widthM: 0.082,
  /** The 60 mm main board plus the 40 mm encoder board. */
  depthM: 0.1,
  /** Panel centre, in the panel's own frame (its origin is the main board's centre). */
  centerZM: 0.02,
} as const

/**
 * One assembled panel as JLCPCB delivers it: the controller, the encoder board
 * hanging from its front edge on two perforated bridges, and a waste piece on
 * each side (the 5 mm rail with the blank filler that sat beside the encoder).
 * Origin and axes are the main board's.
 */
export interface BldcPanel {
  group: Group
  board: BldcControllerPcb
  encoderBoard: BldcEncoderBoard
  /** Rail and filler on the left (-X) side, snapped off along the V-score. */
  leftWaste: Group
  /** Rail and filler on the right (+X) side. */
  rightWaste: Group
}

function createWaste(params: {
  side: -1 | 1
  filler: { x0Mm: number; x1Mm: number; y0Mm: number; y1Mm: number }
}): Group {
  const { side, filler } = params
  const waste = new Group()
  const railCenterXMm = side * (36 + BLDC_PANEL.railWidthMm / 2)
  const railCenterZMm = BLDC_PANEL_SIZE.centerZM / MM
  waste.position.set(
    railCenterXMm * MM,
    BLDC_PCB.undersideM,
    railCenterZMm * MM,
  )
  const thicknessM = BLDC_PCB.thicknessM
  waste.add(
    createBoxMesh({
      size: [BLDC_PANEL.railWidthMm * MM, thicknessM, BLDC_PANEL_SIZE.depthM],
      material: BLDC_SOLDER_MASK_MATERIAL,
      position: [0, thicknessM / 2, 0],
    }),
    createBoxMesh({
      size: [
        (filler.x1Mm - filler.x0Mm) * MM,
        thicknessM,
        (filler.y1Mm - filler.y0Mm) * MM,
      ],
      material: BLDC_SOLDER_MASK_MATERIAL,
      position: [
        ((filler.x0Mm + filler.x1Mm) / 2 - railCenterXMm) * MM,
        thicknessM / 2,
        (-(filler.y0Mm + filler.y1Mm) / 2 - railCenterZMm) * MM,
      ],
    }),
  )
  // The two tooling holes in the rail.
  for (const zM of [-0.038, 0.043])
    waste.add(
      createCylinderMesh({
        radiusTopM: 0.001,
        radiusBottomM: 0.001,
        heightM: thicknessM + 0.0002,
        material: DARK_METAL_MATERIAL,
        position: [0, thicknessM / 2, zM],
        radialSegments: 12,
      }),
    )
  return waste
}

export function createBldcPanel(): BldcPanel {
  const group = new Group()
  const board = createBldcControllerPcb()
  const encoderBoard = createBldcEncoderBoard()
  encoderBoard.group.position.set(
    BLDC_PANEL.encoderCenterMm.xMm * MM,
    BLDC_PCB.undersideM,
    -BLDC_PANEL.encoderCenterMm.yMm * MM,
  )
  const leftWaste = createWaste({ side: -1, filler: BLDC_PANEL.leftFillerMm })
  const rightWaste = createWaste({ side: 1, filler: BLDC_PANEL.rightFillerMm })
  group.add(board.group, encoderBoard.group, leftWaste, rightWaste)
  return { group, board, encoderBoard, leftWaste, rightWaste }
}
