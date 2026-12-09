import {
  type EnclosureColor,
  getUnitInOrder,
  SHIFT_MOTOR_COUNT,
  SHIFT_ORDERS,
} from "lib/job/shopify-orders"
import type { BambuPrinter } from "lib/models/bambu-printer"
import {
  createLabelSheet,
  type LabelSheet,
  LID_STICKER_SHEET,
} from "lib/models/label-sheet"
import {
  createEnclosureCover,
  createEnclosureTray,
  ENCLOSURE_TRAY_HEIGHT_M,
  type EnclosureCover,
  MOTOR_ENCLOSURE,
} from "lib/models/motor-enclosure"
import { createPackingTote, type PackingTote } from "lib/models/packing-tote"
import { createSticker } from "lib/models/sticker"
import {
  createThermalPrinter,
  type ThermalPrinter,
} from "lib/models/thermal-printer"
import {
  createTpuInsert,
  TPU_INSERT,
  type TpuInsert,
} from "lib/models/tpu-insert"
import {
  createWhiteMailerBox,
  WHITE_MAILER_BOX,
  type WhiteMailerBox,
} from "lib/models/white-mailer-box"
import { createBoxMesh, createStandardMaterial } from "lib/scene/primitives"
import { METERS_PER_INCH } from "lib/units"
import { INTEGRATED_BENCH_SPOTS } from "lib/world/bench-spots"
import { type Group, Vector3 } from "three"

/** A 4" x 6" FedEx label, as it lies on the lid. */
export const FEDEX_LABEL = {
  widthM: 6 * METERS_PER_INCH,
  lengthM: 4 * METERS_PER_INCH,
} as const

/** The 4 x 4.75 in, eight-page booklet, folded and stapled. */
export const BOOKLET = {
  widthM: 4.75 * METERS_PER_INCH,
  lengthM: 4 * METERS_PER_INCH,
  thicknessM: 0.0006,
} as const

/** One order's printed TPU insert pair and where it is. */
export interface TpuInsertState {
  insert: TpuInsert
  orderIndex: number
  /** The printer it's printing or printed on; null once it's at pack-out. */
  printer: BambuPrinter | null
  isPrinted: boolean
}

/** What the integrated-motor line has on its benches, beyond the kit's. */
export interface IntegratedBenches {
  /** One mailer per order. */
  orderBoxes: WhiteMailerBox[]
  tpuInserts: TpuInsertState[]
  /** Folded booklets, the top one last. */
  booklets: Group[]
  lidStickerSheets: LabelSheet[]
  /** Boxes with their FedEx labels wait here for the courier. */
  pickupTote: PackingTote
  fedexPrinter: ThermalPrinter
  /** FedEx labels still to print; the next one is the last. */
  fedexRoll: Group[]
}

/** Each unit's enclosure parts, by unit index; null for units past the shift. */
export interface UnitEnclosure {
  tray: Group
  cover: EnclosureCover
}

const SPARE_BOXES = 2
const SPARE_FEDEX_LABELS = 4
const SPARE_BOOKLETS = 4
const LID_STICKER_SHEET_COUNT = 2
const INSERT_PAIRS_PER_STACK = 2
/** Orders whose inserts were printed earlier and wait at pack-out. */
const INSERTS_AT_PACK_OUT = SHIFT_ORDERS.length - 2

/** Where order `orderIndex`'s insert pair waits at pack-out: lower on the bench, upper on top. */
export function getInsertStackPosition(orderIndex: number): Vector3 {
  const stackIndex = Math.floor(orderIndex / INSERT_PAIRS_PER_STACK)
  const level =
    INSERT_PAIRS_PER_STACK - 1 - (orderIndex % INSERT_PAIRS_PER_STACK)
  return INTEGRATED_BENCH_SPOTS.insertStacks[stackIndex % 3]
    .clone()
    .add(new Vector3(0, level * 2 * TPU_INSERT.halfHeightM, 0))
}

/** Put an insert pair at its place at pack-out: the lower, and the upper on top of it. */
export function stackInsertAtPackOut(params: {
  state: TpuInsertState
  bench: Group
}): void {
  const { state, bench } = params
  const base = getInsertStackPosition(state.orderIndex)
  bench.add(state.insert.lower, state.insert.upper)
  state.insert.lower.position.copy(base)
  state.insert.lower.quaternion.identity()
  state.insert.upper.position
    .copy(base)
    .add(new Vector3(0, TPU_INSERT.halfHeightM, 0))
  state.insert.upper.quaternion.identity()
  state.printer = null
  state.isPrinted = true
}

/** Lay an order's freshly printed pair side by side on a printer's plate. */
export function putInsertOnPlate(params: {
  state: TpuInsertState
  printer: BambuPrinter
}): void {
  const { state, printer } = params
  printer.plate.add(state.insert.lower, state.insert.upper)
  state.insert.lower.position.set(0, 0.002, -0.052)
  state.insert.upper.position.set(0, 0.002, 0.052)
  state.insert.lower.quaternion.identity()
  state.insert.upper.quaternion.identity()
  state.printer = printer
}

function stackEnclosureParts(params: {
  table: Group
  color: EnclosureColor
  trays: Group[]
  covers: EnclosureCover[]
}): void {
  const { table, color } = params
  const spots = INTEGRATED_BENCH_SPOTS
  // The first unit of each colour on top.
  for (const [level, tray] of [...params.trays].reverse().entries()) {
    tray.position
      .copy(spots.trayStacks[color])
      .add(new Vector3(0, level * ENCLOSURE_TRAY_HEIGHT_M, 0))
    table.add(tray)
  }
  for (const [level, cover] of [...params.covers].reverse().entries()) {
    cover.group.position
      .copy(spots.coverStacks[color])
      .add(new Vector3(0, level * MOTOR_ENCLOSURE.coverThicknessM, 0))
    table.add(cover.group)
  }
}

/**
 * The assembly bench for integrated motors: no spacer basket, and an
 * enclosure tray and cover for each motor in the shift, stacked by colour.
 */
export function setUpIntegratedAssembly(params: {
  table: Group
  spacerBasket: Group
  spacerStock: Group[]
}): Array<UnitEnclosure | null> {
  params.spacerBasket.removeFromParent()
  params.spacerStock.length = 0
  const enclosures = Array.from(
    { length: SHIFT_MOTOR_COUNT },
    (_, unitIndex) => {
      const { color } = getUnitInOrder(unitIndex).order
      return {
        color,
        tray: createEnclosureTray({ color }),
        cover: createEnclosureCover({ color }),
      }
    },
  )
  for (const color of ["black", "gray"] as const) {
    const ofColor = enclosures.filter((part) => part.color === color)
    stackEnclosureParts({
      table: params.table,
      color,
      trays: ofColor.map((part) => part.tray),
      covers: ofColor.map((part) => part.cover),
    })
  }
  return enclosures.map(({ tray, cover }) => ({ tray, cover }))
}

/** Pack-out and ship-ready set up for orders: mailers, inserts, booklets, stickers, FedEx. */
export function setUpIntegratedPacking(params: {
  packOutBench: Group
  shipReadyBench: Group
  printers: BambuPrinter[]
}): IntegratedBenches {
  const { packOutBench, shipReadyBench } = params
  const spots = INTEGRATED_BENCH_SPOTS
  const boxCount = SHIFT_ORDERS.length + SPARE_BOXES
  const perStack = Math.ceil(boxCount / spots.boxStacks.length)
  const allBoxes = Array.from({ length: boxCount }, () =>
    createWhiteMailerBox({ withFoam: false }),
  )
  for (const [index, box] of allBoxes.entries()) {
    const stackIndex = Math.floor(index / perStack)
    const level = perStack - 1 - (index % perStack)
    box.group.position
      .copy(spots.boxStacks[stackIndex])
      .add(new Vector3(0, level * (WHITE_MAILER_BOX.heightM + 0.004), 0))
    packOutBench.add(box.group)
  }

  const tpuInserts: TpuInsertState[] = SHIFT_ORDERS.map(
    (order, orderIndex) => ({
      insert: createTpuInsert({ motorCount: order.motorCount }),
      orderIndex,
      printer: null,
      isPrinted: false,
    }),
  )
  // The earlier orders' inserts were printed already; the last two have
  // just finished on the P2S and H2S.
  for (const state of tpuInserts) {
    if (state.orderIndex < INSERTS_AT_PACK_OUT)
      stackInsertAtPackOut({ state, bench: packOutBench })
    else {
      const printer = params.printers[state.orderIndex - INSERTS_AT_PACK_OUT]
      putInsertOnPlate({ state, printer })
      state.isPrinted = true
    }
  }

  const booklets = Array.from(
    { length: SHIFT_ORDERS.length + SPARE_BOOKLETS },
    (_, level) => {
      const booklet = createSticker({
        widthM: BOOKLET.widthM,
        lengthM: BOOKLET.lengthM,
        artwork: "booklet",
      })
      booklet.scale.y = BOOKLET.thicknessM / 0.0003
      booklet.position
        .copy(spots.booklets)
        .add(new Vector3(0, level * BOOKLET.thicknessM, 0))
      booklet.rotation.y = (level % 2 === 0 ? 1 : -1) * 0.02
      packOutBench.add(booklet)
      return booklet
    },
  )

  const lidStickerSheets = Array.from(
    { length: LID_STICKER_SHEET_COUNT },
    (_, level) => {
      const sheet = createLabelSheet(LID_STICKER_SHEET)
      sheet.group.position
        .copy(spots.lidStickerSheets)
        .add(new Vector3(0, level * 0.0006, 0))
      packOutBench.add(sheet.group)
      sheet.labels.reverse()
      return sheet
    },
  )

  const pickupTote = createPackingTote({ color: 0x4b3a8c })
  pickupTote.group.position.copy(spots.pickupTote)
  shipReadyBench.add(pickupTote.group)
  // A sign so it reads as the courier's tote.
  pickupTote.group.add(
    createBoxMesh({
      size: [0.12, 0.04, 0.003],
      material: createStandardMaterial({ color: 0xff6200, roughness: 0.6 }),
      position: [0, 0.1, 0.18],
    }),
  )

  const fedexPrinter = createThermalPrinter()
  fedexPrinter.group.position.copy(spots.fedexPrinter)
  shipReadyBench.add(fedexPrinter.group)
  const fedexRoll = Array.from(
    { length: SHIFT_ORDERS.length + SPARE_FEDEX_LABELS },
    () => {
      const label = createSticker({
        widthM: FEDEX_LABEL.lengthM,
        lengthM: FEDEX_LABEL.widthM,
        artwork: "fedex",
      })
      label.visible = false
      fedexPrinter.group.add(label)
      return label
    },
  )

  return {
    orderBoxes: allBoxes.slice(0, SHIFT_ORDERS.length),
    tpuInserts,
    booklets,
    lidStickerSheets,
    pickupTote,
    fedexPrinter,
    fedexRoll,
  }
}
