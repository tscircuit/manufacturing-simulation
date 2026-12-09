import { swingDoor } from "lib/job/tpu-insert-steps"
import { STATIONS } from "lib/layout/station-layout"
import type { SimContext } from "lib/simulation/sim-context"
import { playCue } from "lib/simulation/sound-cues"
import { pickUpInFront, setDownFromCarry } from "lib/tasks/carry-motions"
import { type SimTask, tween } from "lib/tasks/coroutines"
import {
  grabObject,
  moveObject,
  releaseHand,
  walkToStation,
} from "lib/tasks/operator-motions"
import {
  IDENTITY_QUATERNION,
  INTEGRATED_BENCH_SPOTS,
} from "lib/world/bench-spots"
import {
  BOOKLET,
  restackBooklets,
  restackEnclosures,
} from "lib/world/integrated-benches"
import { Group, Object3D, Vector3 } from "three"

/** Trim the two strips, fold, nest and staple: per booklet. */
const BOOKLET_FINISH_SECONDS = 4

/** Enclosure sets printed and still on the P2S or H2S plates. */
export function countEnclosuresOnPlates(ctx: SimContext): number {
  return ctx.world.integrated?.enclosuresOnPlates.length ?? 0
}

/** Printed booklet sheets waiting to be trimmed, folded and stapled. */
export function countBookletsToFinish(ctx: SimContext): number {
  return ctx.world.integrated?.bookletsToFinish.length ?? 0
}

/** Is the enclosure for this unit at the assembly bench, ready to fit? */
export function isEnclosureAtAssembly(
  unitIndex: number,
  ctx: SimContext,
): boolean {
  const unit = ctx.world.units[unitIndex]
  const assembly = ctx.world.tables.assembly_bench
  return (
    unit.enclosureTray?.parent === assembly ||
    unit.enclosureTray?.parent === unit.motor.group
  )
}

/** Hand-carry a little bundle from one bench to another, with grips at its ends. */
function* carryBundle(
  params: {
    bundle: Group
    widthM: number
    heightM: number
    to: {
      station: (typeof STATIONS)[keyof typeof STATIONS]
      parent: Group
      position: Vector3
    }
    label: string
  },
  ctx: SimContext,
): SimTask {
  const { bundle } = params
  const leftGrip = new Object3D()
  leftGrip.position.set(-params.widthM / 2, params.heightM / 2, 0)
  const rightGrip = new Object3D()
  rightGrip.position.set(params.widthM / 2, params.heightM / 2, 0)
  bundle.add(leftGrip, rightGrip)
  ctx.cameraHint = null
  yield* pickUpInFront({ item: bundle, leftGrip, rightGrip }, ctx)
  ctx.statusText = params.label
  yield* walkToStation(params.to.station, ctx)
  yield* setDownFromCarry(
    {
      item: bundle,
      toParent: params.to.parent,
      toPosition: params.to.position,
    },
    ctx,
  )
}

/**
 * Take every finished enclosure set off the P2S and H2S, carry them to the
 * assembly bench and stack them by colour.
 */
export function* collectEnclosures(ctx: SimContext): SimTask {
  const integrated = ctx.world.integrated
  if (!integrated || integrated.enclosuresOnPlates.length === 0) return
  const { world, operator } = ctx
  ctx.progress.isOperatorBusy = true
  const bundle = new Group()
  bundle.position.copy(INTEGRATED_BENCH_SPOTS.enclosureCarryStack)
  world.tables.printer_bench.add(bundle)
  const printers = [
    ...new Set(integrated.enclosuresOnPlates.map((item) => item.printer)),
  ]
  let count = 0
  for (const printer of printers) {
    const sets = integrated.enclosuresOnPlates.filter(
      (item) => item.printer === printer,
    )
    yield* walkToStation(
      printer.model === "P2S" ? STATIONS.p2s : STATIONS.h2s,
      ctx,
    )
    ctx.statusText = `Opening the ${printer.model}: ${sets.length} enclosure ${sets.length === 1 ? "set" : "sets"}`
    yield* swingDoor({ printer, isOpening: true })
    for (const { unitIndex } of sets) {
      const unit = world.units[unitIndex]
      const tray = unit.enclosureTray
      const cover = unit.enclosureCover
      if (!tray || !cover) continue
      ctx.statusText = `Enclosure tray and cover for unit ${unitIndex + 1} off the ${printer.model} plate`
      for (const [index, part] of [tray, cover.group].entries()) {
        yield* grabObject({
          hand: operator.rightHand,
          object: part,
          localGripPoint: new Vector3(0, 0.004, 0.02),
          fingerCurl: 1,
          durationSeconds: 0.45,
        })
        yield* moveObject(
          {
            object: part,
            hand: operator.rightHand,
            parent: bundle,
            localPosition: new Vector3(
              (count % 4) * 0.05 - 0.075,
              index * 0.012 + Math.floor(count / 4) * 0.026,
              0,
            ),
            localQuaternion: IDENTITY_QUATERNION,
            durationSeconds: 0.7,
            arcHeightM: 0.06,
          },
          ctx,
        )
        yield* releaseHand(operator.rightHand)
      }
      count += 1
    }
    integrated.enclosuresOnPlates = integrated.enclosuresOnPlates.filter(
      (item) => item.printer !== printer,
    )
    yield* swingDoor({ printer, isOpening: false })
  }
  const assembly = world.tables.assembly_bench
  yield* carryBundle(
    {
      bundle,
      widthM: 0.22,
      heightM: 0.06,
      to: {
        station: STATIONS.assembly,
        parent: assembly,
        position: INTEGRATED_BENCH_SPOTS.trayStacks.black
          .clone()
          .add(new Vector3(0.05, 0, -0.07)),
      },
      label: `Carrying ${count} enclosure ${count === 1 ? "set" : "sets"} to the assembly bench`,
    },
    ctx,
  )
  assembly.updateMatrixWorld(true)
  for (const part of [...bundle.children]) assembly.attach(part)
  bundle.removeFromParent()
  restackEnclosures({
    table: assembly,
    enclosures: world.units.map((unit) =>
      unit.enclosureTray && unit.enclosureCover
        ? { tray: unit.enclosureTray, cover: unit.enclosureCover }
        : null,
    ),
  })
  ctx.progress.isOperatorBusy = false
  ctx.statusText = `${count} enclosure ${count === 1 ? "set" : "sets"} stacked at assembly`
}

/**
 * At the booklet printer: take the printed duplex sheets, trim the two
 * strips, fold, nest and staple each into a booklet, then carry them to
 * pack-out.
 */
export function* collectBooklets(ctx: SimContext): SimTask {
  const integrated = ctx.world.integrated
  if (!integrated || integrated.bookletsToFinish.length === 0) return
  const { world, operator } = ctx
  const labelBench = world.tables.label_bench
  ctx.progress.isOperatorBusy = true
  yield* walkToStation(STATIONS.bookletPrinter, ctx)
  const finishing = INTEGRATED_BENCH_SPOTS.bookletFinishing
  const sheets = [...integrated.printedBookletSheets]
  const toFinish = [...integrated.bookletsToFinish]
  ctx.statusText = `Taking ${sheets.length} printed booklet sheets off the printer`
  const pile = new Group()
  labelBench.add(pile)
  pile.position.copy(integrated.bookletPrinter.group.position)
  pile.position.y += integrated.bookletPrinter.outputTray.position.y
  labelBench.updateMatrixWorld(true)
  for (const sheet of sheets) pile.attach(sheet)
  yield* grabObject({
    hand: operator.rightHand,
    object: pile,
    localGripPoint: new Vector3(0, 0.002, 0.1),
    fingerCurl: 0.9,
    durationSeconds: 0.6,
  })
  yield* moveObject(
    {
      object: pile,
      hand: operator.rightHand,
      parent: labelBench,
      localPosition: finishing.clone().add(new Vector3(-0.15, 0, 0)),
      localQuaternion: IDENTITY_QUATERNION,
      durationSeconds: 1,
      arcHeightM: 0.08,
    },
    ctx,
  )
  yield* releaseHand(operator.rightHand)
  const done = new Group()
  done.position.copy(finishing)
  labelBench.add(done)
  for (const [index, booklet] of toFinish.entries()) {
    ctx.statusText = `Booklet ${index + 1} of ${toFinish.length}: trim the strips, fold, nest and staple`
    yield* tween({
      durationSeconds: BOOKLET_FINISH_SECONDS,
      onProgress: (progress) => {
        operator.rightHand.targetFingerCurl =
          0.5 + 0.5 * Math.sin(progress * 12)
      },
    })
    playCue("label_press", ctx)
    sheets[index]?.removeFromParent()
    done.add(booklet)
    booklet.position.set(0, index * BOOKLET.thicknessM, 0)
    booklet.quaternion.identity()
    booklet.visible = true
  }
  pile.removeFromParent()
  integrated.printedBookletSheets = []
  integrated.bookletsToFinish = []
  const packBench = world.tables.pack_out_bench
  yield* carryBundle(
    {
      bundle: done,
      widthM: BOOKLET.widthM,
      heightM: toFinish.length * BOOKLET.thicknessM,
      to: {
        station: STATIONS.packOut,
        parent: packBench,
        position: INTEGRATED_BENCH_SPOTS.booklets
          .clone()
          .add(
            new Vector3(0, integrated.booklets.length * BOOKLET.thicknessM, 0),
          ),
      },
      label: `Carrying ${toFinish.length} booklets to pack-out`,
    },
    ctx,
  )
  // New booklets go under the ones already there, so the stack is taken in order.
  integrated.booklets.unshift(...toFinish)
  restackBooklets({ booklets: integrated.booklets, bench: packBench })
  done.removeFromParent()
  ctx.progress.isOperatorBusy = false
  ctx.statusText = `${toFinish.length} booklets added at pack-out`
}
