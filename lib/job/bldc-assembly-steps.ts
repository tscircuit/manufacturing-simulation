import {
  ASSEMBLY_CLOSE_UP,
  SCREW_TURN_RADIANS,
} from "lib/job/assembly-bench-steps"
import { getPointInTableFrame, getTablePoint } from "lib/job/bench-frames"
import { carryTo, place } from "lib/job/bldc-motions"
import {
  BLDC_RIBBON_RADIANS,
  getAssemblyPoses,
  getBldc,
  getBldcParts,
  getMotorPoses,
  type Pose,
  snapTo,
} from "lib/job/bldc-poses"
import { releaseSlot, reserveSlot } from "lib/job/container-slots"
import type { JobStage, JobStep, UnitParams } from "lib/job/job-step"
import { returnScrewdriver, takeScrewdriver } from "lib/job/screwdriver-motions"
import { STATIONS } from "lib/layout/station-layout"
import { GLUE_NOZZLE_TIP_M, MAGNET_CAP } from "lib/models/outrunner-motor"
import type { SimContext } from "lib/simulation/sim-context"
import { playCue } from "lib/simulation/sound-cues"
import {
  runInParallel,
  type SimTask,
  tween,
  waitSeconds,
} from "lib/tasks/coroutines"
import {
  grabObject,
  moveObject,
  reachHand,
  releaseHand,
  trackObjectPoint,
} from "lib/tasks/operator-motions"
import { plugIn } from "lib/tasks/plug-motions"
import { IDENTITY_QUATERNION } from "lib/world/bench-spots"
import {
  BLDC_ASSEMBLY_SPOTS,
  BLDC_ENCODER_CABLE_SLACK,
  BLDC_FLIPPED_QUATERNION,
  BLDC_SCREWS,
  type BldcScrewKind,
  type BldcUnitParts,
  setOutBldcScrews,
} from "lib/world/bldc-benches"
import { type Group, type Object3D, Vector3 } from "three"

const SCREW_DRIVE_SECONDS = 1.1
/** How far a rail or the encoder board is bent before its bridges let go. */
const SNAP_BEND_RADIANS = 0.45

function posesOf(params: UnitParams, ctx: SimContext) {
  const bldc = getBldc(ctx)
  const parts = getBldcParts(params, ctx)
  return {
    bldc,
    parts,
    motorPoses: getMotorPoses({ world: ctx.world, parts }),
    poses: getAssemblyPoses({
      world: ctx.world,
      bldc,
      parts,
      unitIndex: params.unitIndex,
    }),
  }
}

const unitName = (params: UnitParams) => `Controller ${params.unitIndex + 1}`

function* moveScrewdriverTo(
  params: { localPosition: Vector3; durationSeconds: number },
  ctx: SimContext,
): SimTask {
  yield* moveObject(
    {
      object: ctx.world.screwdriver.group,
      hand: ctx.operator.rightHand,
      parent: ctx.world.tables.assembly_bench,
      localPosition: params.localPosition,
      localQuaternion: IDENTITY_QUATERNION,
      durationSeconds: params.durationSeconds,
      arcHeightM: 0.04,
    },
    ctx,
  )
}

/**
 * Drive a set of screws, lying at the front of their bin, down into their
 * seats. The part must be the right way up for the screws to go in from above.
 */
function* driveScrews(
  params: {
    screws: Group[]
    seats: Pose[]
    kind: BldcScrewKind
    /** The part the left hand holds still, and where on it. */
    steady: { object: Object3D; gripPoint: Vector3 }
    describe: (index: number) => string
  },
  ctx: SimContext,
): SimTask {
  const { screwdriver } = ctx.world
  const table = ctx.world.tables.assembly_bench
  const { headHeightM: headM, shankM } = BLDC_SCREWS[params.kind]
  ctx.statusText = "Picking up the screwdriver"
  yield* runInParallel([
    grabObject({
      hand: ctx.operator.leftHand,
      object: params.steady.object,
      localGripPoint: params.steady.gripPoint,
      fingerCurl: 0.4,
      durationSeconds: 0.6,
    }),
    takeScrewdriver(ctx),
  ])
  for (const [index, screw] of params.screws.entries()) {
    const seat = params.seats[index]
    ctx.statusText = `${params.describe(index)}: from the bin`
    yield* moveScrewdriverTo(
      {
        localPosition: getPointInTableFrame(
          {
            tableId: "assembly_bench",
            object: screw,
            localPoint: new Vector3(0, headM + 0.001, 0),
          },
          ctx,
        ),
        durationSeconds: index === 0 ? 0.9 : 0.6,
      },
      ctx,
    )
    // The magnetic bit picks the screw up and stands it upright.
    screwdriver.group.attach(screw)
    const pickupPosition = screw.position.clone()
    const pickupQuaternion = screw.quaternion.clone()
    const onBitPosition = new Vector3(0, -headM, 0)
    yield* tween({
      durationSeconds: 0.18,
      onProgress: (progress) => {
        screw.position.lerpVectors(pickupPosition, onBitPosition, progress)
        screw.quaternion
          .copy(pickupQuaternion)
          .slerp(IDENTITY_QUATERNION, progress)
      },
    })

    ctx.statusText = `${params.describe(index)}: driving it home`
    const seatOnTable = getPointInTableFrame(
      {
        tableId: "assembly_bench",
        object: seat.parent,
        localPoint: seat.position,
      },
      ctx,
    )
    const startY = seatOnTable.y + shankM
    yield* moveScrewdriverTo(
      {
        localPosition: new Vector3(
          seatOnTable.x,
          startY + headM,
          seatOnTable.z,
        ),
        durationSeconds: 0.7,
      },
      ctx,
    )
    table.attach(screw)
    screw.position.set(seatOnTable.x, startY, seatOnTable.z)
    screw.quaternion.identity()
    const toolStartY = screwdriver.group.position.y
    yield* tween({
      durationSeconds: SCREW_DRIVE_SECONDS,
      onProgress: (progress) => {
        screw.position.y = startY - shankM * progress
        screw.rotation.y = -SCREW_TURN_RADIANS * progress
        screwdriver.spinningPart.rotation.y = -SCREW_TURN_RADIANS * progress
        screwdriver.group.position.y = toolStartY - shankM * progress
      },
    })
    snapTo(screw, seat)
  }
  ctx.statusText = "Setting the screwdriver down"
  yield* returnScrewdriver(ctx)
  yield* releaseHand(ctx.operator.leftHand)
}

function* panelOntoMat(params: UnitParams, ctx: SimContext): SimTask {
  const { parts, poses } = posesOf(params, ctx)
  releaseSlot({
    container: ctx.world.motorFoamStand,
    unitIndex: params.unitIndex,
  })
  ctx.statusText = `${unitName(params)}: an assembled panel from the JLCPCB tray onto the mat`
  yield* place(
    {
      object: parts.panel.group,
      pose: poses.panelOnMat,
      hand: ctx.operator.rightHand,
      gripPoint: new Vector3(0.03, 0.004, 0.03),
      seconds: 1.1,
      arcHeightM: 0.08,
    },
    ctx,
  )
}

/** Bend a piece down at its score line until it lets go. */
function* snapOff(
  params: { piece: Object3D; axis: "x" | "z"; radians: number },
  ctx: SimContext,
): SimTask {
  const { piece } = params
  const startY = piece.position.y
  yield* tween({
    durationSeconds: 0.45,
    onProgress: (progress) => {
      piece.rotation[params.axis] = params.radians * progress
      piece.position.y = startY - 0.003 * progress
    },
  })
  playCue("jst_click", ctx)
  yield* waitSeconds(0.1)
}

function* snapOffRails(params: UnitParams, ctx: SimContext): SimTask {
  const { bldc, parts, poses } = posesOf(params, ctx)
  const { leftHand, rightHand } = ctx.operator
  const { panel } = parts
  for (const side of [
    { waste: panel.rightWaste, hand: rightHand, other: leftHand, sign: 1 },
    { waste: panel.leftWaste, hand: leftHand, other: rightHand, sign: -1 },
  ]) {
    ctx.statusText = `${unitName(params)}: snapping off the ${side.sign > 0 ? "right" : "left"} rail along its V-score`
    yield* runInParallel([
      grabObject({
        hand: side.other,
        object: panel.board.group,
        localGripPoint: new Vector3(-side.sign * 0.015, 0.006, 0.005),
        fingerCurl: 0.4,
        durationSeconds: 0.6,
      }),
      grabObject({
        hand: side.hand,
        object: side.waste,
        localGripPoint: new Vector3(0, 0.002, 0.01),
        fingerCurl: 0.9,
        durationSeconds: 0.6,
      }),
    ])
    // The outer edge goes down: about +Z that is a negative turn on the right.
    yield* snapOff(
      { piece: side.waste, axis: "z", radians: -side.sign * SNAP_BEND_RADIANS },
      ctx,
    )
    yield* moveObject(
      {
        object: side.waste,
        hand: side.hand,
        parent: poses.scrap(bldc.scrap.length).parent,
        localPosition: poses.scrap(bldc.scrap.length).position,
        localQuaternion: poses.scrap(bldc.scrap.length).quaternion,
        durationSeconds: 0.9,
        arcHeightM: 0.1,
      },
      ctx,
    )
    bldc.scrap.push(side.waste)
    yield* runInParallel([releaseHand(side.hand), releaseHand(side.other)])
  }
}

function* snapOffEncoderBoard(params: UnitParams, ctx: SimContext): SimTask {
  const { parts, poses } = posesOf(params, ctx)
  const { leftHand, rightHand } = ctx.operator
  const { panel } = parts
  ctx.statusText = `${unitName(params)}: snapping the encoder board off its two bridges`
  yield* runInParallel([
    grabObject({
      hand: leftHand,
      object: panel.board.group,
      localGripPoint: new Vector3(-0.012, 0.006, 0.005),
      fingerCurl: 0.4,
      durationSeconds: 0.6,
    }),
    grabObject({
      hand: rightHand,
      object: panel.encoderBoard.group,
      localGripPoint: new Vector3(0, 0.002, 0.008),
      fingerCurl: 0.9,
      durationSeconds: 0.6,
    }),
  ])
  // Its far end goes down: a positive turn about +X.
  yield* snapOff(
    { piece: panel.encoderBoard.group, axis: "x", radians: SNAP_BEND_RADIANS },
    ctx,
  )
  ctx.statusText = `${unitName(params)}: encoder board set aside until its motor is ready`
  yield* moveObject(
    {
      object: panel.encoderBoard.group,
      hand: rightHand,
      parent: poses.encoderRest.parent,
      localPosition: poses.encoderRest.position,
      localQuaternion: poses.encoderRest.quaternion,
      durationSeconds: 0.8,
      arcHeightM: 0.06,
    },
    ctx,
  )
  yield* runInParallel([releaseHand(rightHand), releaseHand(leftHand)])
}

function* boardIntoBase(params: UnitParams, ctx: SimContext): SimTask {
  const { parts, poses } = posesOf(params, ctx)
  ctx.statusText = `${unitName(params)}: a printed base from the stack`
  yield* place(
    {
      object: parts.base.group,
      pose: poses.baseOnMat,
      hand: ctx.operator.leftHand,
      gripPoint: new Vector3(-0.045, 0.004, 0),
      seconds: 1,
      arcHeightM: 0.09,
    },
    ctx,
  )
  ctx.statusText = `${unitName(params)}: the board onto the base's four posts`
  yield* place(
    {
      object: parts.panel.board.group,
      pose: poses.boardInBase,
      hand: ctx.operator.rightHand,
      gripPoint: new Vector3(0.03, 0.006, 0.02),
      seconds: 1,
      arcHeightM: 0.05,
    },
    ctx,
  )
  // Nothing of the panel is left on the mat.
  parts.panel.group.removeFromParent()
}

function* driveBoardScrews(params: UnitParams, ctx: SimContext): SimTask {
  const { bldc, parts, poses } = posesOf(params, ctx)
  parts.boardScrews = setOutBldcScrews({
    bin: bldc.m3ScrewBin,
    kind: "m3",
    count: poses.boardScrews.length,
  })
  yield* driveScrews(
    {
      screws: parts.boardScrews,
      seats: poses.boardScrews,
      kind: "m3",
      steady: {
        object: parts.base.group,
        gripPoint: new Vector3(-0.048, 0.004, 0),
      },
      describe: (index) =>
        `${unitName(params)}: M3 x 8 board screw ${index + 1} of 4`,
    },
    ctx,
  )
}

function* fitScreen(params: UnitParams, ctx: SimContext): SimTask {
  const { parts, poses } = posesOf(params, ctx)
  const { leftHand, rightHand } = ctx.operator
  ctx.statusText = `${unitName(params)}: a printed lid onto the mat`
  yield* place(
    {
      object: parts.lid.group,
      pose: poses.lidOnMat,
      hand: leftHand,
      gripPoint: new Vector3(-0.04, 0.02, 0),
      seconds: 1,
      arcHeightM: 0.08,
    },
    ctx,
  )
  ctx.statusText = `${unitName(params)}: the OLED glass into the roof, ribbon down through its slot`
  const { ribbon } = parts.oled
  yield* runInParallel([
    carryTo(
      {
        object: parts.oled.group,
        pose: poses.screenInLid,
        hand: rightHand,
        gripPoint: new Vector3(0.018, 0.001, 0),
        seconds: 1.2,
        arcHeightM: 0.1,
      },
      ctx,
    ),
    (function* (): SimTask {
      yield* waitSeconds(0.9)
      yield* tween({
        durationSeconds: 0.6,
        onProgress: (progress) => {
          ribbon.rotation.x = BLDC_RIBBON_RADIANS.hanging * progress
        },
      })
    })(),
  ])
  yield* releaseHand(rightHand)
  ctx.statusText = `${unitName(params)}: the screen door over the glass`
  yield* place(
    {
      object: parts.door,
      pose: poses.doorOnLid,
      hand: rightHand,
      gripPoint: new Vector3(0.02, 0.002, 0),
      seconds: 1,
      arcHeightM: 0.09,
    },
    ctx,
  )
}

function* driveDoorScrews(params: UnitParams, ctx: SimContext): SimTask {
  const { bldc, parts, poses } = posesOf(params, ctx)
  parts.doorScrews = setOutBldcScrews({
    bin: bldc.m2ScrewBin,
    kind: "m2",
    count: poses.doorScrews.length,
  })
  yield* driveScrews(
    {
      screws: parts.doorScrews,
      seats: poses.doorScrews,
      kind: "m2",
      steady: {
        object: parts.lid.group,
        gripPoint: new Vector3(-0.043, 0.015, 0.02),
      },
      describe: (index) =>
        `${unitName(params)}: M2 x 4 screen-door screw ${index + 1} of 2`,
    },
    ctx,
  )
}

const CAP_NAMES = ["UP", "DOWN", "OK", "BACK", "ARM"]

function* fitButtonCaps(params: UnitParams, ctx: SimContext): SimTask {
  const { parts, poses } = posesOf(params, ctx)
  const { leftHand, rightHand } = ctx.operator
  ctx.statusText = `${unitName(params)}: turning the lid roof-down for the button caps`
  yield* place(
    {
      object: parts.lid.group,
      pose: poses.lidTurnedOver,
      hand: leftHand,
      gripPoint: new Vector3(-0.04, 0.02, 0),
      seconds: 1.1,
      arcHeightM: 0.09,
    },
    ctx,
  )
  for (const [index, cap] of parts.caps.entries()) {
    ctx.statusText = `${unitName(params)}: ${CAP_NAMES[index]} cap into its guide (${index + 1} of 5)`
    yield* place(
      {
        object: cap,
        pose: poses.capsInLid[index],
        hand: rightHand,
        gripPoint: new Vector3(0, 0.006, 0),
        fingerCurl: 0.95,
        seconds: 0.7,
        arcHeightM: 0.07,
      },
      ctx,
    )
  }
}

function* closeCase(params: UnitParams, ctx: SimContext): SimTask {
  const { parts, poses } = posesOf(params, ctx)
  const { leftHand, rightHand } = ctx.operator
  const { ribbon } = parts.oled
  ctx.statusText = `${unitName(params)}: the base, board down, over the upturned lid`
  yield* carryTo(
    {
      object: parts.base.group,
      pose: poses.baseOverLid,
      hand: rightHand,
      gripPoint: new Vector3(0.048, 0.004, 0),
      seconds: 1.3,
      arcHeightM: 0.1,
    },
    ctx,
  )
  ctx.statusText = `${unitName(params)}: ribbon into J21, latch flipped shut`
  yield* reachHand({
    hand: leftHand,
    getTarget: trackObjectPoint({
      object: ribbon,
      localPoint: new Vector3(0, 0, 0.018),
    }),
    durationSeconds: 0.6,
  })
  yield* tween({
    durationSeconds: 0.7,
    onProgress: (progress) => {
      ribbon.rotation.x =
        BLDC_RIBBON_RADIANS.hanging +
        (BLDC_RIBBON_RADIANS.inSocket - BLDC_RIBBON_RADIANS.hanging) * progress
    },
  })
  playCue("jst_click", ctx)
  yield* releaseHand(leftHand)
  ctx.statusText = `${unitName(params)}: base down onto the lid, over the five buttons`
  yield* moveObject(
    {
      object: parts.base.group,
      hand: rightHand,
      parent: poses.baseOnLid.parent,
      localPosition: poses.baseOnLid.position,
      localQuaternion: poses.baseOnLid.quaternion,
      durationSeconds: 0.7,
    },
    ctx,
  )
  yield* releaseHand(rightHand)
}

function* driveCaseScrews(params: UnitParams, ctx: SimContext): SimTask {
  const { bldc, parts, poses } = posesOf(params, ctx)
  parts.caseScrews = setOutBldcScrews({
    bin: bldc.m2ScrewBin,
    kind: "m2",
    count: poses.caseScrews.length,
  })
  yield* driveScrews(
    {
      screws: parts.caseScrews,
      seats: poses.caseScrews,
      kind: "m2",
      steady: {
        object: parts.base.group,
        gripPoint: new Vector3(0.048, 0.002, 0),
      },
      describe: (index) =>
        `${unitName(params)}: M2 x 4 case screw ${index + 1} of 4`,
    },
    ctx,
  )
}

function* caseUprightKnobOn(params: UnitParams, ctx: SimContext): SimTask {
  const { parts, poses } = posesOf(params, ctx)
  const { leftHand, rightHand } = ctx.operator
  ctx.statusText = `${unitName(params)}: turning the closed case the right way up`
  // The lid carries the base while the case is upside down.
  yield* place(
    {
      object: parts.lid.group,
      pose: poses.baseOnMat,
      hand: rightHand,
      gripPoint: new Vector3(0.043, 0.012, 0),
      seconds: 1.1,
      arcHeightM: 0.1,
    },
    ctx,
  )
  // From here on the base carries everything.
  snapTo(parts.base.group, poses.baseOnMat)
  snapTo(parts.lid.group, poses.lidOnBase)
  ctx.statusText = `${unitName(params)}: SPEED knob pushed onto its shaft`
  yield* place(
    {
      object: parts.knob,
      pose: poses.knobOnShaft,
      hand: leftHand,
      gripPoint: new Vector3(0, 0.008, 0),
      fingerCurl: 0.95,
      seconds: 1,
      arcHeightM: 0.1,
    },
    ctx,
  )
}

function* holderOntoMotor(params: UnitParams, ctx: SimContext): SimTask {
  const { bldc, parts, motorPoses } = posesOf(params, ctx)
  const { leftHand, rightHand } = ctx.operator
  ctx.statusText = `${unitName(params)}: its motor into the holding block, base up`
  yield* place(
    {
      object: parts.motor.group,
      pose: motorPoses.motorInNest,
      hand: rightHand,
      gripPoint: new Vector3(0, 0.014, 0.012),
      seconds: 1.3,
      arcHeightM: 0.12,
    },
    ctx,
  )
  ctx.statusText = `${unitName(params)}: the printed holder onto the motor's base, posts up`
  yield* place(
    {
      object: parts.holder.group,
      pose: motorPoses.holderOnMotor,
      hand: leftHand,
      gripPoint: new Vector3(0.012, -0.008, 0.016),
      seconds: 1.2,
      arcHeightM: 0.1,
    },
    ctx,
  )
  parts.motorScrews = setOutBldcScrews({
    bin: bldc.m3BrassBin,
    kind: "m3_brass",
    count: motorPoses.motorScrews.length,
  })
  yield* driveScrews(
    {
      screws: parts.motorScrews,
      seats: motorPoses.motorScrews,
      kind: "m3_brass",
      steady: {
        object: parts.holder.group,
        gripPoint: new Vector3(-0.012, -0.01, 0.016),
      },
      describe: (index) =>
        `${unitName(params)}: brass M3 x 5 holder screw ${index + 1} of 4`,
    },
    ctx,
  )
}

/** Touch the glue bottle's nozzle to a point on a part, then set the bottle back. */
function* dabGlue(
  params: { on: Object3D; localPoint: Vector3 },
  ctx: SimContext,
): SimTask {
  const { glueBottle } = getBldc(ctx)
  const table = ctx.world.tables.assembly_bench
  const hand = ctx.operator.rightHand
  yield* grabObject({
    hand,
    object: glueBottle,
    localGripPoint: new Vector3(0, 0.02, 0),
    fingerCurl: 0.9,
    durationSeconds: 0.5,
  })
  // Turned nozzle-down over the spot.
  const spot = getPointInTableFrame(
    {
      tableId: "assembly_bench",
      object: params.on,
      localPoint: params.localPoint,
    },
    ctx,
  )
  yield* moveObject(
    {
      object: glueBottle,
      hand,
      parent: table,
      localPosition: spot.add(new Vector3(0, GLUE_NOZZLE_TIP_M + 0.0005, 0)),
      localQuaternion: BLDC_FLIPPED_QUATERNION,
      durationSeconds: 0.8,
      arcHeightM: 0.06,
    },
    ctx,
  )
  yield* waitSeconds(0.35)
  yield* moveObject(
    {
      object: glueBottle,
      hand,
      parent: table,
      localPosition: BLDC_ASSEMBLY_SPOTS.glueBottle,
      localQuaternion: IDENTITY_QUATERNION,
      durationSeconds: 0.8,
      arcHeightM: 0.06,
    },
    ctx,
  )
  yield* releaseHand(hand)
}

function* magnetIntoCapOntoShaft(params: UnitParams, ctx: SimContext): SimTask {
  const { parts, motorPoses } = posesOf(params, ctx)
  const { leftHand, rightHand } = ctx.operator
  ctx.statusText = `${unitName(params)}: a printed magnet cap onto the mat, slot up`
  yield* place(
    {
      object: parts.magnetCap,
      pose: motorPoses.capOnMat,
      hand: leftHand,
      gripPoint: new Vector3(0, -0.004, 0),
      fingerCurl: 0.95,
      seconds: 0.9,
      arcHeightM: 0.06,
    },
    ctx,
  )
  ctx.statusText = `${unitName(params)}: a drop of glue in the cap's slot`
  yield* dabGlue(
    { on: parts.magnetCap, localPoint: new Vector3(0, -MAGNET_CAP.lengthM, 0) },
    ctx,
  )
  ctx.statusText = `${unitName(params)}: the 6 x 3 mm magnet into the slot, standing on its edge`
  yield* place(
    {
      object: parts.magnet,
      pose: motorPoses.magnetInCap,
      hand: rightHand,
      gripPoint: new Vector3(0, 0, 0),
      fingerCurl: 0.95,
      seconds: 1,
      arcHeightM: 0.05,
    },
    ctx,
  )
  ctx.statusText = `${unitName(params)}: a drop of glue on the end of the motor's shaft`
  yield* dabGlue({ on: parts.motor.rotor, localPoint: new Vector3() }, ctx)
  ctx.statusText = `${unitName(params)}: the cap through the holder's hole onto the shaft end, magnet outward`
  yield* carryTo(
    {
      object: parts.magnetCap,
      pose: motorPoses.capOnShaft,
      hand: rightHand,
      gripPoint: new Vector3(0, -0.006, 0),
      fingerCurl: 0.95,
      seconds: 1.2,
      arcHeightM: 0.08,
    },
    ctx,
  )
  ctx.statusText = `${unitName(params)}: holding the cap centred in the hole while the glue grabs`
  yield* waitSeconds(1.5)
  yield* releaseHand(rightHand)
}

function* encoderBoardOntoPosts(params: UnitParams, ctx: SimContext): SimTask {
  const { bldc, parts, motorPoses } = posesOf(params, ctx)
  ctx.statusText = `${unitName(params)}: the encoder board onto the four posts, chip toward the magnet`
  yield* place(
    {
      object: parts.panel.encoderBoard.group,
      pose: motorPoses.encoderOnHolder,
      hand: ctx.operator.leftHand,
      gripPoint: new Vector3(0, 0.001, 0.012),
      seconds: 1.3,
      arcHeightM: 0.1,
    },
    ctx,
  )
  parts.encoderScrews = setOutBldcScrews({
    bin: bldc.m25BrassBin,
    kind: "m2_5_brass",
    count: motorPoses.encoderScrews.length,
  })
  yield* driveScrews(
    {
      screws: parts.encoderScrews,
      seats: motorPoses.encoderScrews,
      kind: "m2_5_brass",
      steady: {
        object: parts.holder.group,
        gripPoint: new Vector3(-0.012, -0.01, 0.016),
      },
      describe: (index) =>
        `${unitName(params)}: brass M2.5 x 5 encoder board screw ${index + 1} of 4`,
    },
    ctx,
  )
}

/** From here the encoder cable belongs to the motor: its slack follows the motor about. */
function tieCableToMotor(parts: BldcUnitParts): void {
  const { cable } = parts.encoderCable
  cable.slackFrame = parts.motor.group
  cable.slackOffset.copy(BLDC_ENCODER_CABLE_SLACK)
}

function* cableInAndIntoTray(params: UnitParams, ctx: SimContext): SimTask {
  const { parts, poses, motorPoses } = posesOf(params, ctx)
  const { leftHand, rightHand } = ctx.operator
  const { motorPlug, boardPlug } = parts.encoderCable
  ctx.statusText = `${unitName(params)}: the encoder cable into J30 on the encoder board`
  yield* plugIn(
    { plug: motorPlug, hand: rightHand, port: parts.panel.encoderBoard.header },
    ctx,
  )
  tieCableToMotor(parts)
  yield* place(
    {
      object: boardPlug.group,
      pose: motorPoses.encoderPlugStowed,
      hand: leftHand,
      gripPoint: new Vector3(0, 0.004, 0),
      fingerCurl: 0.95,
      seconds: 0.9,
      arcHeightM: 0.06,
    },
    ctx,
  )
  const slotIndex = reserveSlot({
    container: ctx.world.finishedRack,
    unitIndex: params.unitIndex,
  })
  ctx.statusText = `${unitName(params)}: the motor out of the block, onto its stand, into the tray`
  yield* place(
    {
      object: parts.motor.group,
      pose: motorPoses.inFinishedTray(slotIndex),
      hand: rightHand,
      gripPoint: new Vector3(0, 0.014, 0.012),
      seconds: 1.5,
      arcHeightM: 0.14,
    },
    ctx,
  )
  ctx.statusText = `${unitName(params)}: the controller beside it, ready for the test bench`
  yield* place(
    {
      object: parts.base.group,
      pose: poses.inFinishedTray(slotIndex),
      hand: leftHand,
      gripPoint: new Vector3(-0.043, 0.02, 0.02),
      seconds: 1.3,
      arcHeightM: 0.12,
    },
    ctx,
  )
}

/** Finish a unit's assembly at once and set it in the finished tray, for starting a session further down the line. */
export function buildBldcUnitInstantly(
  params: UnitParams,
  ctx: SimContext,
): void {
  const { bldc, parts, poses, motorPoses } = posesOf(params, ctx)
  const { world } = ctx
  releaseSlot({ container: world.motorFoamStand, unitIndex: params.unitIndex })
  for (const waste of [parts.panel.rightWaste, parts.panel.leftWaste]) {
    snapTo(waste, poses.scrap(bldc.scrap.length))
    bldc.scrap.push(waste)
  }
  snapTo(parts.panel.board.group, poses.boardInBase)
  parts.panel.group.removeFromParent()
  const seatScrews = (
    seats: Pose[],
    bin: Group,
    kind: BldcScrewKind,
  ): Group[] => {
    const screws = setOutBldcScrews({ bin, kind, count: seats.length })
    for (const [index, screw] of screws.entries()) snapTo(screw, seats[index])
    return screws
  }
  parts.boardScrews = seatScrews(poses.boardScrews, bldc.m3ScrewBin, "m3")
  snapTo(parts.oled.group, poses.screenInLid)
  parts.oled.ribbon.rotation.x = BLDC_RIBBON_RADIANS.inSocket
  snapTo(parts.door, poses.doorOnLid)
  parts.doorScrews = seatScrews(poses.doorScrews, bldc.m2ScrewBin, "m2")
  for (const [index, cap] of parts.caps.entries())
    snapTo(cap, poses.capsInLid[index])
  snapTo(parts.lid.group, poses.lidOnBase)
  parts.caseScrews = seatScrews(poses.caseScrews, bldc.m2ScrewBin, "m2")
  snapTo(parts.knob, poses.knobOnShaft)
  // The motor: holder, magnet in its cap on the shaft, encoder board, cable.
  snapTo(parts.holder.group, motorPoses.holderOnMotor)
  parts.motorScrews = seatScrews(
    motorPoses.motorScrews,
    bldc.m3BrassBin,
    "m3_brass",
  )
  snapTo(parts.magnet, motorPoses.magnetInCap)
  snapTo(parts.magnetCap, motorPoses.capOnShaft)
  const encoderBoard = parts.panel.encoderBoard
  snapTo(encoderBoard.group, motorPoses.encoderOnHolder)
  parts.encoderScrews = seatScrews(
    motorPoses.encoderScrews,
    bldc.m25BrassBin,
    "m2_5_brass",
  )
  snapTo(parts.encoderCable.motorPlug.group, {
    parent: encoderBoard.group,
    position: encoderBoard.header.position,
    quaternion: encoderBoard.header.quaternion,
  })
  snapTo(parts.encoderCable.boardPlug.group, motorPoses.encoderPlugStowed)
  tieCableToMotor(parts)
  const slotIndex = reserveSlot({
    container: world.finishedRack,
    unitIndex: params.unitIndex,
  })
  snapTo(parts.motor.group, motorPoses.inFinishedTray(slotIndex))
  snapTo(parts.base.group, poses.inFinishedTray(slotIndex))
  const unit = world.units[params.unitIndex]
  unit.stage = "assembled"
  unit.nextStepIndex = 0
}

const focusOn =
  (spot: Vector3): JobStep["getFocusPoint"] =>
  (_params, ctx) =>
    getTablePoint(
      {
        tableId: "assembly_bench",
        localPoint: spot.clone().add(new Vector3(0, 0.03, -0.02)),
      },
      ctx,
    )
const snapFocus = focusOn(BLDC_ASSEMBLY_SPOTS.snap)
const workFocus = focusOn(BLDC_ASSEMBLY_SPOTS.work)
const lidFocus = focusOn(BLDC_ASSEMBLY_SPOTS.lidWork)
const motorFocus = focusOn(BLDC_ASSEMBLY_SPOTS.motorNest)

const step = (
  label: string,
  getFocusPoint: JobStep["getFocusPoint"],
  run: JobStep["run"],
): JobStep => ({
  label,
  station: STATIONS.assembly,
  closeUpView: ASSEMBLY_CLOSE_UP,
  getFocusPoint,
  run,
})

/**
 * Assembly of the double-sided BLDC controller and its motor. An assembled
 * JLCPCB panel and five printed parts become a closed case; it goes together
 * upside down, because the button caps hang in the lid's guides. The panel's
 * encoder board then goes on a motor: the printed holder is screwed to the
 * motor's base, the magnet is glued into its cap and the cap onto the shaft's
 * end, and the board is screwed to the holder's posts, facing the magnet.
 */
export const BLDC_ASSEMBLY_STAGE: JobStage = {
  label: "Assembly",
  isPerUnit: true,
  steps: [
    step("Panel from the tray onto the mat", snapFocus, panelOntoMat),
    step("Snap off the two side rails", snapFocus, snapOffRails),
    step("Snap off the encoder board", snapFocus, snapOffEncoderBoard),
    step("Board onto the printed base", workFocus, boardIntoBase),
    step("Drive 4 M3 board screws", workFocus, driveBoardScrews),
    step("Screen and its door into the lid", lidFocus, fitScreen),
    step("Drive 2 M2 door screws", lidFocus, driveDoorScrews),
    step("Lid over, 5 button caps in", lidFocus, fitButtonCaps),
    step("Ribbon into J21, close the case", lidFocus, closeCase),
    step("Drive 4 M2 case screws", lidFocus, driveCaseScrews),
    step("Case upright, knob on", workFocus, caseUprightKnobOn),
    step("Motor base-up, holder on, 4 M3", motorFocus, holderOntoMotor),
    step(
      "Glue magnet in cap, cap on shaft",
      motorFocus,
      magnetIntoCapOntoShaft,
    ),
    step("Encoder board on posts, 4 M2.5", motorFocus, encoderBoardOntoPosts),
    step(
      "Encoder cable in, both into the tray",
      motorFocus,
      cableInAndIntoTray,
    ),
  ],
}
