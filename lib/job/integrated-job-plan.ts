import { INTEGRATED_ASSEMBLY_STAGE } from "lib/job/integrated-assembly-steps"
import {
  FEDEX_LABEL_STAGE,
  HAND_TO_FEDEX_STEP,
  INTEGRATED_PACK_STAGE,
} from "lib/job/integrated-pack-steps"
import { createJobPlan, type JobPlan } from "lib/job/job-plan"

/**
 * The NEMA17 motor with the integrated USB controller, shipped to Shopify
 * customers. Each motor is assembled with its board in a printed enclosure and
 * spin-tested; then each order (1 to 3 motors) is packed in its own mailer with
 * a TPU insert, lid stickers, a booklet and a box label, gets its own FedEx
 * label, and goes out in the pickup tote. No Amazon carton.
 */
export const INTEGRATED_JOB_PLAN: JobPlan = createJobPlan({
  productLine: "integrated",
  assemblyStage: INTEGRATED_ASSEMBLY_STAGE,
  packOutStage: INTEGRATED_PACK_STAGE,
  loadCartonStage: FEDEX_LABEL_STAGE,
  sealAndShipStep: HAND_TO_FEDEX_STEP,
})
