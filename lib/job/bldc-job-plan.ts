import { BLDC_ASSEMBLY_STAGE } from "lib/job/bldc-assembly-steps"
import {
  BLDC_PACK_STAGE,
  BLDC_SHIP_STAGE,
  BLDC_TOTE_TO_DOOR_STEP,
} from "lib/job/bldc-pack-steps"
import { BLDC_TEST_STAGE } from "lib/job/bldc-test-steps"
import { createJobPlan, type JobPlan } from "lib/job/job-plan"
import {
  createShuttleSteps,
  FINISHED_RACK_SHUTTLE,
  READY_RACK_SHUTTLE,
  TOTE_SHUTTLE,
} from "lib/job/transfer-steps"

const BUILT_TRAY_STEPS = createShuttleSteps({
  shuttle: { ...FINISHED_RACK_SHUTTLE, name: "tray of built controllers" },
  carryLabel: "Carry the built tray to the test bench",
  returnLabel: "Return the empty tray to assembly",
})
const PASSED_TRAY_STEPS = createShuttleSteps({
  shuttle: { ...READY_RACK_SHUTTLE, name: "passed tray" },
  carryLabel: "Carry the passed tray to pack-out",
  returnLabel: "Return the empty passed tray to test",
})
const TOTE_STEPS = createShuttleSteps({
  shuttle: TOTE_SHUTTLE,
  carryLabel: "Carry the tote to ship-ready",
  returnLabel: "Return the empty tote to pack-out",
})

/**
 * The double-sided RP2040 USB-PD BLDC controller, as its first JLCPCB order
 * is built: an assembled panel is snapped apart, the board goes into its
 * printed case with the screen, five button caps and the knob, and the
 * panel's encoder board goes on a motor, facing a magnet glued to its shaft.
 * The firmware is loaded and the controller spins that motor, then both are
 * boxed and taken to the door.
 */
export const BLDC_JOB_PLAN: JobPlan = createJobPlan({
  productLine: "bldc",
  assemblyStage: BLDC_ASSEMBLY_STAGE,
  qcStage: BLDC_TEST_STAGE,
  packOutStage: BLDC_PACK_STAGE,
  loadCartonStage: BLDC_SHIP_STAGE,
  sealAndShipStep: BLDC_TOTE_TO_DOOR_STEP,
  transferSteps: {
    carryFinishedRack: BUILT_TRAY_STEPS.carry,
    returnFinishedRack: BUILT_TRAY_STEPS.returnHome,
    carryReadyRack: PASSED_TRAY_STEPS.carry,
    returnReadyRack: PASSED_TRAY_STEPS.returnHome,
    carryTote: TOTE_STEPS.carry,
    returnTote: TOTE_STEPS.returnHome,
  },
})
