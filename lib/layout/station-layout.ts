import { FLOOR_PLAN } from "lib/layout/floor-plan"
import { METERS_PER_INCH } from "lib/units"

export type TableId =
  | "assembly_bench"
  | "qc_bench"
  | "pack_out_bench"
  | "ship_ready_bench"
  | "printer_bench"
  | "label_bench"
  | "laser_bench"
  | "tpu_bench"

/**
 * Units per batch: the motor foam stand, both racks and the tote each hold a
 * full batch, and one Amazon carton ships it.
 */
export const BATCH_SIZE = 25

/**
 * Electric standing desk with a 72" x 30" top, set to 42" for a 6'2"
 * operator: about 10 cm below his elbows, so he works upright.
 */
export const WORK_TABLE = {
  lengthM: 1.83,
  depthM: 0.76,
  topHeightM: 42 * METERS_PER_INCH,
  topThicknessM: 0.025,
} as const

/**
 * Table placement on the floor. Each table's long axis is its local X and the
 * operator works from its local +Z edge, facing local -Z.
 * `ccwYawRadians` is a counterclockwise rotation seen from above (Three.js
 * rotation about +Y).
 */
export interface TablePlacement {
  centerXM: number
  centerZM: number
  ccwYawRadians: number
  label: string
  /** Position along the line, shown on the station sign; 0 for benches off the line. */
  lineOrder: number
}

/** The line runs north to south along the window wall, one 6' table per station. */
const LINE_TABLE_CENTER_XM = 0.52
const LINE_FIRST_TABLE_CENTER_ZM = 2.0
const LINE_TABLE_PITCH_M = 1.83 + 0.05
/** Tables along the line face east, so their local +X points north. */
const LINE_TABLE_CCW_YAW_RADIANS = Math.PI / 2
/** Benches on the east wall face west. */
const EAST_WALL_TABLE_CENTER_XM = FLOOR_PLAN.widthM - 0.45
const EAST_WALL_TABLE_CCW_YAW_RADIANS = -Math.PI / 2

function placeOnLine(params: {
  lineOrder: number
  label: string
}): TablePlacement {
  return {
    centerXM: LINE_TABLE_CENTER_XM,
    centerZM:
      LINE_FIRST_TABLE_CENTER_ZM + (params.lineOrder - 1) * LINE_TABLE_PITCH_M,
    ccwYawRadians: LINE_TABLE_CCW_YAW_RADIANS,
    ...params,
  }
}

function placeOnEastWall(params: {
  centerZM: number
  label: string
}): TablePlacement {
  return {
    centerXM: EAST_WALL_TABLE_CENTER_XM,
    centerZM: params.centerZM,
    ccwYawRadians: EAST_WALL_TABLE_CCW_YAW_RADIANS,
    label: params.label,
    lineOrder: 0,
  }
}

// Positions follow the line description; adjust once the real layout is measured.
export const TABLE_PLACEMENTS: Record<TableId, TablePlacement> = {
  assembly_bench: placeOnLine({ lineOrder: 1, label: "Assembly bench" }),
  qc_bench: placeOnLine({ lineOrder: 2, label: "QC bench" }),
  pack_out_bench: placeOnLine({ lineOrder: 3, label: "Pack-out bench" }),
  ship_ready_bench: placeOnLine({ lineOrder: 4, label: "Ship-ready bench" }),
  // Where the P2S bench stood in the first version, south of the washroom.
  printer_bench: placeOnEastWall({ centerZM: 5.6, label: "3D printers" }),
  label_bench: placeOnEastWall({
    centerZM: 5.6 + LINE_TABLE_PITCH_M,
    label: "Label printer",
  }),
  // Next along the east wall: the UV laser that engraves the kit boxes.
  laser_bench: placeOnEastWall({
    centerZM: 5.6 + 2 * LINE_TABLE_PITCH_M,
    label: "UV laser",
  }),
  // Integrated-motor line only, where the kit line's laser stands: the P1S
  // that prints the TPU inserts.
  tpu_bench: placeOnEastWall({
    centerZM: 5.6 + 2 * LINE_TABLE_PITCH_M,
    label: "TPU printer (P1S)",
  }),
}

/** Which benches stand where. A bench missing from the layout isn't on the floor. */
export type TableLayout = Partial<Record<TableId, TablePlacement>>

/** The full kit line: assembly, QC, pack-out and ship-ready, plus printers, labels and the box laser. */
export const KIT_TABLE_LAYOUT: TableLayout = {
  assembly_bench: TABLE_PLACEMENTS.assembly_bench,
  qc_bench: TABLE_PLACEMENTS.qc_bench,
  pack_out_bench: TABLE_PLACEMENTS.pack_out_bench,
  ship_ready_bench: TABLE_PLACEMENTS.ship_ready_bench,
  printer_bench: TABLE_PLACEMENTS.printer_bench,
  label_bench: TABLE_PLACEMENTS.label_bench,
  laser_bench: TABLE_PLACEMENTS.laser_bench,
}

/**
 * The bare-unit line has no assembly bench: boards start at QC. QC, bagging
 * and ship-ready move up the window wall into the first three places.
 */
export const BARE_UNIT_TABLE_LAYOUT: TableLayout = {
  qc_bench: placeOnLine({ lineOrder: 1, label: "QC bench" }),
  pack_out_bench: placeOnLine({ lineOrder: 2, label: "Bagging bench" }),
  ship_ready_bench: placeOnLine({ lineOrder: 3, label: "Ship-ready bench" }),
  printer_bench: TABLE_PLACEMENTS.printer_bench,
  label_bench: TABLE_PLACEMENTS.label_bench,
  // No kit boxes on this line, so no box laser.
}

/**
 * The integrated motor line uses the kit's benches. The P2S and H2S print
 * the motor enclosures; a P1S on its own bench, where the kit's laser stands,
 * prints the TPU inserts. The label bench also has the booklet printer.
 */
export const INTEGRATED_TABLE_LAYOUT: TableLayout = {
  assembly_bench: TABLE_PLACEMENTS.assembly_bench,
  qc_bench: TABLE_PLACEMENTS.qc_bench,
  pack_out_bench: TABLE_PLACEMENTS.pack_out_bench,
  ship_ready_bench: TABLE_PLACEMENTS.ship_ready_bench,
  printer_bench: TABLE_PLACEMENTS.printer_bench,
  label_bench: TABLE_PLACEMENTS.label_bench,
  tpu_bench: TABLE_PLACEMENTS.tpu_bench,
}

/**
 * The BLDC controller line uses only the four line benches. Its boards come
 * assembled from JLCPCB and its case parts arrive printed, so no printer,
 * label or laser bench stands on the floor.
 */
export const BLDC_TABLE_LAYOUT: TableLayout = {
  assembly_bench: TABLE_PLACEMENTS.assembly_bench,
  qc_bench: placeOnLine({ lineOrder: 2, label: "Test bench" }),
  pack_out_bench: TABLE_PLACEMENTS.pack_out_bench,
  ship_ready_bench: TABLE_PLACEMENTS.ship_ready_bench,
}

/** Placements in a layout, for checking where the floor is free. */
export function getLayoutPlacements(layout: TableLayout): TablePlacement[] {
  return Object.values(layout).filter(
    (placement): placement is TablePlacement => placement !== undefined,
  )
}

/** A place to stand at a table, measured in the table's local frame. */
export interface Station {
  tableId: TableId
  alongTableM: number
  standoffFromEdgeM: number
}

export const STATIONS = {
  assembly: {
    tableId: "assembly_bench",
    alongTableM: 0,
    standoffFromEdgeM: 0.3,
  },
  /** In front of the finished-motor rack, downstream end of the assembly bench. */
  assemblyRack: {
    tableId: "assembly_bench",
    alongTableM: -0.62,
    standoffFromEdgeM: 0.3,
  },
  qc: { tableId: "qc_bench", alongTableM: -0.05, standoffFromEdgeM: 0.3 },
  packOut: {
    tableId: "pack_out_bench",
    alongTableM: 0,
    standoffFromEdgeM: 0.3,
  },
  /** Downstream end of the pack-out bench, by the labels and the tote. */
  packOutLabels: {
    tableId: "pack_out_bench",
    alongTableM: -0.4,
    standoffFromEdgeM: 0.3,
  },
  shipReady: {
    tableId: "ship_ready_bench",
    alongTableM: 0.15,
    standoffFromEdgeM: 0.3,
  },
  shipReadyLabel: {
    tableId: "ship_ready_bench",
    alongTableM: -0.15,
    standoffFromEdgeM: 0.3,
  },
  p2s: {
    tableId: "printer_bench",
    alongTableM: -0.45,
    standoffFromEdgeM: 0.32,
  },
  h2s: { tableId: "printer_bench", alongTableM: 0.35, standoffFromEdgeM: 0.36 },
  labelPrinter: {
    tableId: "label_bench",
    alongTableM: 0,
    standoffFromEdgeM: 0.3,
  },
  /** In front of the P1S on the TPU printer bench. */
  p1s: { tableId: "tpu_bench", alongTableM: 0, standoffFromEdgeM: 0.32 },
  /** In front of the booklet printer at the left end of the label bench. */
  bookletPrinter: {
    tableId: "label_bench",
    alongTableM: -0.6,
    standoffFromEdgeM: 0.3,
  },
  /** In front of the UV laser's slide. */
  uvLaser: {
    tableId: "laser_bench",
    alongTableM: 0.1,
    standoffFromEdgeM: 0.3,
  },
} satisfies Record<string, Station>

/** Floor spot by the entry door where sealed cartons wait for pickup. */
export const OUTBOUND_SPOT = {
  xM: FLOOR_PLAN.widthM - 1.1,
  zM: 0.75,
  ccwYawRadians: 0,
}

export const OPERATOR_START = { xM: 2.9, zM: 1.2, ccwYawRadians: -0.6 }
