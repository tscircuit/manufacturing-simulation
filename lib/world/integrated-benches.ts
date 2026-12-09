import {
  type EnclosureColor,
  getUnitInOrder,
  SHIFT_MOTOR_COUNT,
  SHIFT_ORDERS,
} from "lib/job/shopify-orders"
import { type BambuPrinter, createBambuPrinter } from "lib/models/bambu-printer"
import {
  type BookletPrinter,
  createBookletPrinter,
} from "lib/models/booklet-printer"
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
import { Group, Vector3 } from "three"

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
  /** The P1S on its own bench: it prints one order's TPU insert pair per plate. */
  tpuPrinter: BambuPrinter
  /** Enclosure sets (tray and cover) still on the P2S or H2S plate, by unit. */
  enclosuresOnPlates: Array<{ unitIndex: number; printer: BambuPrinter }>
  /** Folded booklets at pack-out, the top one last. */
  booklets: Group[]
  /** The colour duplex laser on the label bench, its printed sheets in the tray, top last. */
  bookletPrinter: BookletPrinter
  printedBookletSheets: Group[]
  /** One booklet per printed sheet, made up (trimmed, folded, stapled) when collected. */
  bookletsToFinish: Group[]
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
const SPARE_BOOKLETS = 2
/** Booklets already made up at pack-out when the shift starts; the rest are printed, not yet folded. */
const BOOKLETS_AT_PACK_OUT = 4
/** Motors whose enclosures were printed earlier and wait at assembly; the rest are on the printer plates. */
const ENCLOSURES_AT_ASSEMBLY = 8
const LID_STICKER_SHEET_COUNT = 2
const INSERT_PAIRS_PER_STACK = 2
/** Orders whose inserts were printed earlier and wait at pack-out. */
const INSERTS_AT_PACK_OUT = SHIFT_ORDERS.length - 1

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

/** Where booklet `level` (0 at the bottom) sits in the pack-out stack. */
export function getBookletStackPosition(level: number): Vector3 {
  return INTEGRATED_BENCH_SPOTS.booklets
    .clone()
    .add(new Vector3(0, level * BOOKLET.thicknessM, 0))
}

/** Square every booklet at pack-out up in its stack, bottom first. */
export function restackBooklets(params: {
  booklets: Group[]
  bench: Group
}): void {
  for (const [level, booklet] of params.booklets.entries()) {
    params.bench.add(booklet)
    booklet.position.copy(getBookletStackPosition(level))
    booklet.quaternion.identity()
    booklet.rotation.y = (level % 2 === 0 ? 1 : -1) * 0.02
    booklet.visible = true
  }
}

/** Lay a printed enclosure set (tray and cover) on a printer's plate, slot `slot`. */
function putEnclosureOnPlate(params: {
  enclosure: UnitEnclosure
  printer: BambuPrinter
  slot: number
}): void {
  const { enclosure, printer, slot } = params
  const x = (slot - 0.5) * 0.06
  printer.plate.add(enclosure.tray, enclosure.cover.group)
  enclosure.tray.position.set(x, 0.002, -0.035)
  enclosure.cover.group.position.set(x, 0.002, 0.035)
  enclosure.tray.quaternion.identity()
  enclosure.cover.group.quaternion.identity()
}

/**
 * Stack every enclosure set still waiting at the assembly bench by colour,
 * the lowest unit number on top. Call after more arrive from the printers.
 */
export function restackEnclosures(params: {
  table: Group
  enclosures: Array<UnitEnclosure | null>
}): void {
  for (const color of ["black", "gray"] as const) {
    const waiting = params.enclosures.filter(
      (enclosure, unitIndex): enclosure is UnitEnclosure =>
        enclosure !== null &&
        getUnitInOrder(unitIndex).order.color === color &&
        (enclosure.tray.parent === params.table ||
          enclosure.tray.parent === null),
    )
    stackEnclosureParts({
      table: params.table,
      color,
      trays: waiting.map((part) => part.tray),
      covers: waiting
        .map((part) => part.cover)
        .filter(
          (cover) => cover.group.parent === params.table || !cover.group.parent,
        ),
    })
  }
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
  const enclosures: Array<UnitEnclosure | null> = Array.from(
    { length: SHIFT_MOTOR_COUNT },
    (_, unitIndex) => {
      const { color } = getUnitInOrder(unitIndex).order
      return {
        tray: createEnclosureTray({ color }),
        cover: createEnclosureCover({ color }),
      }
    },
  )
  // The later motors' enclosures are still on the printers (see setUpIntegratedPacking).
  restackEnclosures({
    table: params.table,
    enclosures: enclosures.map((enclosure, unitIndex) =>
      unitIndex < ENCLOSURES_AT_ASSEMBLY ? enclosure : null,
    ),
  })
  return enclosures
}

/** Pack-out and ship-ready set up for orders: mailers, inserts, booklets, stickers, FedEx. */
export function setUpIntegratedPacking(params: {
  packOutBench: Group
  shipReadyBench: Group
  labelBench: Group
  tpuBench: Group
  /** The P2S and H2S, which print the enclosures on this line. */
  enclosurePrinters: BambuPrinter[]
  enclosures: Array<UnitEnclosure | null>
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
  // The earlier orders' inserts were printed already; the last one has
  // just finished on the P1S.
  const tpuPrinter = createBambuPrinter("P1S")
  tpuPrinter.group.position.copy(spots.tpuPrinter)
  params.tpuBench.add(tpuPrinter.group)
  for (const state of tpuInserts) {
    if (state.orderIndex < INSERTS_AT_PACK_OUT)
      stackInsertAtPackOut({ state, bench: packOutBench })
    else {
      putInsertOnPlate({ state, printer: tpuPrinter })
      state.isPrinted = true
    }
  }

  // The last four motors' enclosures have just finished, two on each printer.
  const enclosuresOnPlates: IntegratedBenches["enclosuresOnPlates"] = []
  for (const [unitIndex, enclosure] of params.enclosures.entries()) {
    if (!enclosure || unitIndex < ENCLOSURES_AT_ASSEMBLY) continue
    const offset = unitIndex - ENCLOSURES_AT_ASSEMBLY
    const printer = params.enclosurePrinters[Math.floor(offset / 2) % 2]
    putEnclosureOnPlate({ enclosure, printer, slot: offset % 2 })
    enclosuresOnPlates.push({ unitIndex, printer })
  }

  const allBooklets = Array.from(
    { length: SHIFT_ORDERS.length + SPARE_BOOKLETS },
    () => {
      const booklet = createSticker({
        widthM: BOOKLET.widthM,
        lengthM: BOOKLET.lengthM,
        artwork: "booklet",
      })
      booklet.scale.y = BOOKLET.thicknessM / 0.0003
      return booklet
    },
  )
  const booklets = allBooklets.slice(0, BOOKLETS_AT_PACK_OUT)
  restackBooklets({ booklets, bench: packOutBench })
  // The rest are printed duplex sheets in the booklet printer's tray.
  const bookletPrinter = createBookletPrinter()
  bookletPrinter.group.position.copy(spots.bookletPrinter)
  params.labelBench.add(bookletPrinter.group)
  const bookletsToFinish = allBooklets.slice(BOOKLETS_AT_PACK_OUT)
  const sheetMaterial = createStandardMaterial({
    color: 0xf6f6f2,
    roughness: 0.9,
  })
  const printedBookletSheets = bookletsToFinish.map((booklet, level) => {
    booklet.visible = false
    bookletPrinter.group.add(booklet)
    const sheet = new Group()
    sheet.add(
      createBoxMesh({
        size: [0.216, 0.0004, 0.279],
        material: sheetMaterial,
        position: [0, 0.0002, 0],
      }),
    )
    bookletPrinter.outputTray.add(sheet)
    sheet.position.y = level * 0.0004
    sheet.rotation.y = (level % 2 === 0 ? 1 : -1) * 0.015
    return sheet
  })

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
    tpuPrinter,
    enclosuresOnPlates,
    booklets,
    bookletPrinter,
    printedBookletSheets,
    bookletsToFinish,
    lidStickerSheets,
    pickupTote,
    fedexPrinter,
    fedexRoll,
  }
}
