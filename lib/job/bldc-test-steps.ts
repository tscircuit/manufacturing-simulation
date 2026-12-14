import { getTablePoint } from "lib/job/bench-frames"
import { place } from "lib/job/bldc-motions"
import { getBldcParts, getTestPoses, snapTo } from "lib/job/bldc-poses"
import { releaseSlot, reserveSlot } from "lib/job/container-slots"
import type { JobStage, JobStep, UnitParams } from "lib/job/job-step"
import { setQcDisplay } from "lib/job/qc-bench-steps"
import { STATIONS } from "lib/layout/station-layout"
import {
  BLDC_POWER_LEVER_TRAVEL_M,
  BLDC_STATUS_LED_COLORS,
} from "lib/models/bldc-controller-pcb"
import { OLED_SCREEN_COLORS } from "lib/models/oled-module"
import type { SimContext } from "lib/simulation/sim-context"
import { playCue } from "lib/simulation/sound-cues"
import {
  runInParallel,
  type SimTask,
  smoothstep,
  tween,
  waitSeconds,
} from "lib/tasks/coroutines"
import {
  grabObject,
  reachHand,
  releaseHand,
  trackObjectPoint,
} from "lib/tasks/operator-motions"
import { plugIn, unplug } from "lib/tasks/plug-motions"
import {
  BLDC_ENCODER_PLUG_STOW,
  BLDC_QC_SPOTS,
  BLDC_REAR_PLUG_REST_QUATERNION,
  BLDC_USB_PLUG_REST_QUATERNION,
} from "lib/world/bldc-benches"
import { type Object3D, Vector3 } from "three"

/** From the operator's right, so the laptop stays out of the way of the controller. */
const TEST_CLOSE_UP = {
  azimuthRadians: 1.15,
  elevationRadians: 0.9,
  distanceM: 0.7,
}
const FLASH_SECONDS = 2.5
const SPIN_SECONDS = 3.5
/** The 2212 is held to a slow, safe speed on the bench. */
const SPIN_REVOLUTIONS = 14
/** How far the SPEED knob is turned for the test, clockwise from its stop. */
const KNOB_TEST_RADIANS = -1.4
const BUTTON_TRAVEL_M = 0.0008
const PHASE_NAMES = ["U", "V", "W"]

const unitName = (params: UnitParams) => `Controller ${params.unitIndex + 1}`

function boardOf(params: UnitParams, ctx: SimContext) {
  return getBldcParts(params, ctx).panel.board
}

function* controllerOntoMat(params: UnitParams, ctx: SimContext): SimTask {
  const parts = getBldcParts(params, ctx)
  releaseSlot({
    container: ctx.world.finishedRack,
    unitIndex: params.unitIndex,
  })
  const poses = getTestPoses(ctx.world)
  ctx.statusText = `${unitName(params)}: from the tray onto the test mat, buttons toward you`
  yield* place(
    {
      object: parts.base.group,
      pose: poses.onTestMat,
      hand: ctx.operator.leftHand,
      gripPoint: new Vector3(-0.043, 0.02, 0.02),
      seconds: 1.2,
      arcHeightM: 0.12,
    },
    ctx,
  )
  ctx.statusText = `${unitName(params)}: its motor behind it, leads toward the sockets`
  yield* place(
    {
      object: parts.motor.group,
      pose: poses.motorOnTestMat,
      hand: ctx.operator.rightHand,
      gripPoint: new Vector3(0, 0.014, 0.012),
      seconds: 1.2,
      arcHeightM: 0.12,
    },
    ctx,
  )
}

function* tapTrackpad(ctx: SimContext): SimTask {
  const hand = ctx.operator.rightHand
  yield* reachHand({
    hand,
    getTarget: trackObjectPoint({ object: ctx.world.laptop.trackpad }),
    durationSeconds: 0.8,
  })
  hand.targetFingerCurl = 0.5
  yield* waitSeconds(0.25)
  yield* releaseHand(hand)
}

function* flashFirmware(params: UnitParams, ctx: SimContext): SimTask {
  const parts = getBldcParts(params, ctx)
  const board = boardOf(params, ctx)
  ctx.statusText = `${unitName(params)}: laptop's USB-C into the DATA socket`
  yield* plugIn(
    {
      plug: ctx.world.qcDataCable.plug,
      hand: ctx.operator.leftHand,
      port: board.dataPort,
    },
    ctx,
  )
  ctx.statusText = `${unitName(params)}: a blank RP2040 shows up as a USB drive; copying the firmware`
  yield* tapTrackpad(ctx)
  setQcDisplay("testing", ctx)
  yield* waitSeconds(FLASH_SECONDS)
  setQcDisplay("idle", ctx)
  // The board restarts into its firmware: status light, screen and a chirp.
  board.statusLed.material.color.setHex(BLDC_STATUS_LED_COLORS.idle)
  parts.oled.screen.material.color.setHex(OLED_SCREEN_COLORS.on)
  playCue("board_chirp", ctx)
  ctx.statusText = `${unitName(params)}: firmware running, screen on`
  yield* waitSeconds(0.4)
}

function* connectMotor(params: UnitParams, ctx: SimContext): SimTask {
  const parts = getBldcParts(params, ctx)
  const board = boardOf(params, ctx)
  const { leftHand, rightHand } = ctx.operator
  ctx.statusText = `${unitName(params)}: USB-PD charger into the PWR socket`
  yield* plugIn(
    {
      plug: ctx.world.qcPowerCable.plug,
      hand: leftHand,
      port: board.powerPort,
    },
    ctx,
  )
  for (const [index, lead] of parts.motorLeads.entries()) {
    ctx.statusText = `${unitName(params)}: motor lead ${PHASE_NAMES[index]} into its 4 mm socket`
    yield* plugIn(
      { plug: lead.plug, hand: rightHand, port: board.motorSockets[index] },
      ctx,
    )
  }
  ctx.statusText = `${unitName(params)}: encoder cable into J20`
  yield* plugIn(
    {
      plug: parts.encoderCable.boardPlug,
      hand: leftHand,
      port: board.encoderHeader,
    },
    ctx,
  )
}

/** Press a button cap down and let it spring back. */
function* pressCap(
  params: { cap: Object3D; hand: SimContext["operator"]["rightHand"] },
  ctx: SimContext,
): SimTask {
  const { cap, hand } = params
  yield* reachHand({
    hand,
    getTarget: trackObjectPoint({
      object: cap,
      localPoint: new Vector3(0, 0.0145, 0),
    }),
    durationSeconds: 0.6,
  })
  hand.targetFingerCurl = 0.5
  const restY = cap.position.y
  yield* tween({
    durationSeconds: 0.3,
    onProgress: (progress) => {
      cap.position.y = restY - BUTTON_TRAVEL_M * Math.sin(Math.PI * progress)
    },
  })
  cap.position.y = restY
  playCue("usb_click", ctx)
}

function* runMotorTest(params: UnitParams, ctx: SimContext): SimTask {
  const parts = getBldcParts(params, ctx)
  const board = boardOf(params, ctx)
  const { rightHand } = ctx.operator
  const lever = board.powerLever
  const leverOffZ = lever.position.z

  ctx.statusText = `${unitName(params)}: POWER switch on, 20 V from USB-PD`
  yield* reachHand({
    hand: rightHand,
    getTarget: trackObjectPoint({ object: lever }),
    durationSeconds: 0.6,
  })
  yield* tween({
    durationSeconds: 0.2,
    onProgress: (progress) => {
      lever.position.z = leverOffZ + BLDC_POWER_LEVER_TRAVEL_M * progress
    },
  })
  playCue("usb_click", ctx)

  ctx.statusText = `${unitName(params)}: starting the test on the laptop`
  yield* tapTrackpad(ctx)
  setQcDisplay("testing", ctx)

  ctx.statusText = `${unitName(params)}: ARM pressed, the bridge is live`
  yield* pressCap({ cap: parts.caps[4], hand: rightHand }, ctx)
  board.statusLed.material.color.setHex(BLDC_STATUS_LED_COLORS.running)

  ctx.statusText = `${unitName(params)}: turning SPEED up, the motor spins and the magnet's angle is read`
  yield* grabObject({
    hand: rightHand,
    object: parts.knob,
    localGripPoint: new Vector3(0, 0.009, 0),
    fingerCurl: 0.95,
    durationSeconds: 0.5,
  })
  // The cap and its magnet are glued to the shaft, so they turn with the can.
  const { rotor } = parts.motor
  const startRadians = rotor.rotation.y
  yield* tween({
    durationSeconds: SPIN_SECONDS,
    onProgress: (progress) => {
      // Knob up over the first fifth, back down over the last fifth.
      const knobUp =
        smoothstep(Math.min(1, progress / 0.2)) -
        smoothstep(Math.max(0, (progress - 0.8) / 0.2))
      parts.knob.rotation.y = KNOB_TEST_RADIANS * knobUp
      // The motor follows the knob: its angle is the running sum of the speed.
      const ramp = 0.2
      const cruise = 1 / (1 - ramp)
      const travelled =
        progress < ramp
          ? (cruise * progress * progress) / (2 * ramp)
          : progress > 1 - ramp
            ? 1 - (cruise * (1 - progress) * (1 - progress)) / (2 * ramp)
            : cruise * (progress - ramp / 2)
      rotor.rotation.y =
        startRadians + SPIN_REVOLUTIONS * Math.PI * 2 * travelled
    },
  })
  parts.knob.rotation.y = 0
  yield* releaseHand(rightHand)

  setQcDisplay("pass", ctx)
  playCue("qc_pass", ctx)
  ctx.statusText = `${unitName(params)}: passed. ARM off, POWER off`
  yield* pressCap({ cap: parts.caps[4], hand: rightHand }, ctx)
  board.statusLed.material.color.setHex(BLDC_STATUS_LED_COLORS.idle)
  yield* reachHand({
    hand: rightHand,
    getTarget: trackObjectPoint({ object: lever }),
    durationSeconds: 0.5,
  })
  yield* tween({
    durationSeconds: 0.2,
    onProgress: (progress) => {
      lever.position.z = leverOffZ + BLDC_POWER_LEVER_TRAVEL_M * (1 - progress)
    },
  })
  lever.position.z = leverOffZ
  yield* releaseHand(rightHand)
}

function* unplugAndIntoTray(params: UnitParams, ctx: SimContext): SimTask {
  const { world, operator } = ctx
  const parts = getBldcParts(params, ctx)
  const board = boardOf(params, ctx)
  const bench = world.tables.qc_bench
  const poses = getTestPoses(world)
  // The motor's own plugs go back beside the motor and travel on with it.
  ctx.statusText = `${unitName(params)}: unplugging the encoder cable and the three motor leads`
  yield* unplug(
    {
      plug: parts.encoderCable.boardPlug,
      hand: operator.leftHand,
      restParent: parts.motor.group,
      restPosition: BLDC_ENCODER_PLUG_STOW,
      restQuaternion: BLDC_REAR_PLUG_REST_QUATERNION,
    },
    ctx,
  )
  for (const lead of [...parts.motorLeads].reverse())
    yield* unplug(
      {
        plug: lead.plug,
        hand: operator.rightHand,
        restParent: parts.motor.group,
        restPosition: lead.stowPosition,
        restQuaternion: BLDC_REAR_PLUG_REST_QUATERNION,
      },
      ctx,
    )
  ctx.statusText = `${unitName(params)}: unplugging both USB-C cables`
  yield* runInParallel([
    unplug(
      {
        plug: world.qcDataCable.plug,
        hand: operator.leftHand,
        restParent: bench,
        restPosition: BLDC_QC_SPOTS.dataPlugRest,
        restQuaternion: BLDC_USB_PLUG_REST_QUATERNION,
      },
      ctx,
    ),
    unplug(
      {
        plug: world.qcPowerCable.plug,
        hand: operator.rightHand,
        restParent: bench,
        restPosition: BLDC_QC_SPOTS.powerPlugRest,
        restQuaternion: BLDC_USB_PLUG_REST_QUATERNION,
      },
      ctx,
    ),
  ])
  board.statusLed.material.color.setHex(BLDC_STATUS_LED_COLORS.off)
  parts.oled.screen.material.color.setHex(OLED_SCREEN_COLORS.off)
  setQcDisplay("idle", ctx)

  const slotIndex = reserveSlot({
    container: world.readyRack,
    unitIndex: params.unitIndex,
  })
  ctx.statusText = `${unitName(params)}: tested, into the passed tray with its motor`
  yield* place(
    {
      object: parts.motor.group,
      pose: poses.motorInPassedTray(slotIndex),
      hand: operator.rightHand,
      gripPoint: new Vector3(0, 0.014, 0.012),
      seconds: 1.2,
      arcHeightM: 0.12,
    },
    ctx,
  )
  yield* place(
    {
      object: parts.base.group,
      pose: poses.inPassedTray(slotIndex),
      hand: operator.leftHand,
      gripPoint: new Vector3(-0.043, 0.02, 0.02),
      seconds: 1.2,
      arcHeightM: 0.12,
    },
    ctx,
  )
}

/** Move a built unit straight to the passed tray, as if it had been flashed and tested. */
export function testBldcUnitInstantly(
  params: UnitParams,
  ctx: SimContext,
): void {
  const { world } = ctx
  const parts = getBldcParts(params, ctx)
  releaseSlot({ container: world.finishedRack, unitIndex: params.unitIndex })
  const slotIndex = reserveSlot({
    container: world.readyRack,
    unitIndex: params.unitIndex,
  })
  const poses = getTestPoses(world)
  snapTo(parts.base.group, poses.inPassedTray(slotIndex))
  snapTo(parts.motor.group, poses.motorInPassedTray(slotIndex))
  const unit = world.units[params.unitIndex]
  unit.stage = "tested"
  unit.nextStepIndex = 0
}

const testFocus: JobStep["getFocusPoint"] = (_params, ctx) =>
  getTablePoint(
    {
      tableId: "qc_bench",
      localPoint: BLDC_QC_SPOTS.test
        .clone()
        .add(new Vector3(0.03, 0.04, -0.06)),
    },
    ctx,
  )

const step = (label: string, run: JobStep["run"]): JobStep => ({
  label,
  station: STATIONS.qc,
  closeUpView: TEST_CLOSE_UP,
  getFocusPoint: testFocus,
  run,
})

/**
 * Programming and test of a built controller. The RP2040 arrives blank, so
 * the first plug-in is also the firmware load: with no case opening for BOOT
 * or RESET, this relies on a blank chip starting as a USB drive. Then the
 * controller drives its own motor and reads the magnet on its shaft.
 */
export const BLDC_TEST_STAGE: JobStage = {
  label: "Test",
  isPerUnit: true,
  steps: [
    step("Controller and motor onto the test mat", controllerOntoMat),
    step("DATA in, load the firmware", flashFirmware),
    step("PWR, 3 motor leads, encoder cable", connectMotor),
    step("Power on, ARM, spin the motor", runMotorTest),
    step("Unplug all, into the passed tray", unplugAndIntoTray),
  ],
}
