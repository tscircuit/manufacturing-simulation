const standard =
  "https://law.resource.org/pub/us/cfr/ibr/inc/ieee/ieee.c63.4.2014.pdf"
const manual =
  "https://www.harogic.com/wp-content/uploads/2026/08/HAROGIC-All-New-SAN-Product-Manual-V1.4.pdf"
export const sources = {
  cispr: {
    label: "CISPR 16-1-1 measuring apparatus",
    url: "https://webstore.iec.ch/en/publication/29",
  },
  receiver: { label: "HAROGIC SAN manual", url: manual },
  filter: { label: "ANSI C63.4 §4.2", url: standard + "#page=31" },
  calibration: { label: "ANSI C63.4 §4.7", url: standard + "#page=38" },
  detector: {
    label: "47 CFR §15.35",
    url: "https://www.ecfr.gov/current/title-47/section-15.35",
  },
  traceability: {
    label: "NIST traceability",
    url: "https://www.nist.gov/metrology/metrological-traceability",
  },
  comb: {
    label: "Tekbox comb manual",
    url: "https://www.tekbox.com/product/TBCG1_25MHz_Manual.pdf",
  },
  generator: {
    label: "Keysight EXG specifications",
    url: "https://www.keysight.com/content/dam/keysight/en/doc/ungate/product-fact-sheets/5991-0677.pdf",
  },
  transfer: {
    label: "Power sensor substitution",
    url: "https://helpfiles.keysight.com/calsoft/N7813A/Help/Content/performance/stationcal.htm",
  },
}

export type StageId =
  | "reference"
  | "level"
  | "filter"
  | "detectors"
  | "record"
  | "comb"
type SourceKey = keyof typeof sources
interface Stage {
  id: StageId
  name: string
  title: string
  path: string[]
  actions: string[]
  record: string
  sources: SourceKey[]
}

export const stages: Stage[] = [
  {
    id: "reference",
    name: "Set the reference",
    title: "Establish the level at the test cable",
    path: ["CW generator", "50 Ω test cable", "Calibrated power sensor"],
    actions: [
      "Identify the new SAN-60 by serial number and confirm EMI option 74 in SAStudio4. Obtain HAROGIC’s verification procedure, tolerances and serial-specific calibration data for the modes you plan to use.",
      "Connect USB data and power. HAROGIC specifies a 10-minute warm-up at 25 °C for its published specifications. Warm up the references as directed. With RF off, attach the calibrated sensor at the end of the cable and adapters that will feed the receiver.",
      "Zero the sensor as directed, select the frequency and apply its calibration factor. Enable a stable continuous-wave (CW) tone and read the delivered level. A source with traceable level at this connector can also establish the reference directly.",
    ],
    record:
      "Save the source frequency, power at the cable end, reference serial numbers, certificate dates and uncertainty. This connector is the reference plane.",
    sources: ["receiver", "transfer", "traceability"],
  },
  {
    id: "level",
    name: "Compare receiver levels",
    title: "Substitute the receiver for the sensor",
    path: ["CW generator", "Same test cable", "Calibrated pad", "SAN-60 RF IN"],
    actions: [
      "Mute the source. Remove the sensor and fit a characterized attenuator for the weaker level. Mate the N-male plug to the SAN’s N-female RF input. Keep the cable and source setting from the reference reading.",
      "Restore the tone and read the level and frequency. Subtract the pad’s actual loss at this frequency from the sensor reading. The indication error is the receiver reading minus the expected level.",
      "Repeat at the procedure’s frequencies and levels across 30 MHz–5 GHz, including weak and strong inputs and the preamp, input attenuation and reference-level settings used in the field. Check frequency accuracy against an independent known frequency.",
    ],
    record:
      "Save expected and indicated values, signed error, settings and uncertainty for each point. Include adapter differences and mismatch in the transfer. Compare against the specified tolerances.",
    sources: ["calibration", "transfer"],
  },
  {
    id: "filter",
    name: "Measure the filter",
    title: "Trace the 1 MHz EMI filter",
    path: [
      "Stepped CW source",
      "50 Ω test cable",
      "Calibrated pad",
      "Fixed-tuned SAN-60",
    ],
    actions: [
      "Above 1 GHz select the 1 MHz EMI filter in the measurement mode you will use. Keep the receiver fixed at the test frequency, with sufficient signal above its noise and below overload.",
      "Hold the delivered tone level constant and step the generator across both sides of the filter. Read the same tuned receiver channel at every offset. Normalize the response to its center value.",
      "Compare the full curve with the CISPR 16-1-1:2010-11 Figure 4 selectivity mask. ANSI C63.4 §4.2 also permits the specified impulse-bandwidth methods. Check the 120 kHz EMI filter used for the lower band per the instrument procedure.",
    ],
    record:
      "Save offset, relative response, receiver mode and the applicable mask or impulse-bandwidth result. A single −6 dB width leaves the filter skirts untested.",
    sources: ["filter", "cispr", "detector"],
  },
  {
    id: "detectors",
    name: "Exercise the detectors",
    title: "Apply the prescribed pulses",
    path: [
      "Calibrated pulse source",
      "50 Ω test cable",
      "Characterized pad",
      "SAN-60 RF IN",
    ],
    actions: [
      "Mute the output and connect an EMI receiver calibrator specified for the test band. For a method that uses gated RF, use a characterized modulated carrier. Account for cable and pad loss over the pulse spectrum.",
      "Set the pulse amplitude, width, repetition rate and observation time from the receiver verification method. Test peak and linear-voltage average above 1 GHz. Test quasi-peak below 1 GHz when relying on that detector.",
      "Compare each indication with the prescribed response and tolerance. Check the pulsed input’s overload margin and repeatability. Use the band’s specified waveform and settings for each run.",
    ],
    record:
      "Save source waveform and calibration, carrier or impulse band, repetition rate, receiver bandwidth, detector, dwell time, expected response and error.",
    sources: ["cispr", "filter", "detector"],
  },
  {
    id: "record",
    name: "Close the record",
    title: "Document the covered modes and limits",
    path: ["50 Ω termination", "SAN-60 RF IN", "SAStudio4 log"],
    actions: [
      "Terminate the input in 50 Ω for the receiver noise-floor check. Finish the manufacturer’s applicable sensitivity, gain, linearity, overload and other performance checks before signing the scope.",
      "Bind each reading to its limit and uncertainty. Include reference calibration, attenuation, mismatch, drift and repeatability. Apply the documented decision rule and identify any uncovered or out-of-tolerance points.",
      "Retain as-found results. If adjustment is needed, use the authorized adjustment procedure or service and repeat the affected tests for the as-left record. Keep antenna-factor calibration and site-validation evidence separately.",
    ],
    record:
      "Keep the serials, firmware and software versions, date, operator, environmental conditions, procedure revision, raw traces, assessment and next confirmation date. Extend the scope to 6 GHz if BOOTSEL is included.",
    sources: ["calibration", "traceability"],
  },
  {
    id: "comb",
    name: "Check for drift",
    title: "Repeat the shielded comb baseline",
    path: [
      "TBCG1-25MHz",
      "Internal antenna ⇢ pickup",
      "Shield feedthrough",
      "SAN-60 RF IN",
    ],
    actions: [
      "After calibration, mount the Tekbox comb and receiving antenna on fixed marks inside a closed shielded fixture. Run the pickup coax through the shield’s RF bulkhead to the receiver. The cutaway shows the enclosed hookup.",
      "Power the comb with its 9 V battery. Capture several identifiable teeth with fixed positions, polarization, cables, receiver settings and battery condition. Save this trace as the baseline for this arrangement.",
      "Before later field runs, repeat the setup and compare the same teeth. Investigate shifts outside the repeatability established for this fixture, including connector, cable, battery and receiver changes.",
    ],
    record:
      "Log the baseline ID and level change at each tooth. This repeatability check covers the assembled path. Absolute receiver level, filter response and detector weighting come from the conducted steps.",
    sources: ["comb", "calibration"],
  },
]

interface EquipmentItem {
  name: string
  use: string
  stage: StageId
  source?: SourceKey
}
export const equipment: EquipmentItem[] = [
  {
    name: "HAROGIC new SAN-60 · option 74",
    use: "Receiver under test. Verify option activation and obtain its serial-specific certificate and EMI performance procedure. The new series has a 50 Ω N-female RF input.",
    stage: "level",
    source: "receiver",
  },
  {
    name: "Host, USB data and DC supply",
    use: "A supported Windows or Linux computer with SAStudio4, a USB 3 data lead, and the specified 5 V / 3 A USB-C supply and power lead. Save settings and raw traces on the host.",
    stage: "reference",
    source: "receiver",
  },
  {
    name: "Tunable CW signal generator",
    use: "A leveled source spanning the test band, with tuning room for the filter offsets. A Keysight N5171B with option 506 covers up to 6 GHz and suits the 5 GHz plan. Its frequency reference needs known accuracy.",
    stage: "reference",
    source: "generator",
  },
  {
    name: "Traceable RF power sensor and readout",
    use: "Match the frequencies, power range and connector reference plane. Use a compatible meter or USB readout and current calibration factors. This transfer is optional when the source’s delivered level and uncertainty are already established.",
    stage: "reference",
    source: "transfer",
  },
  {
    name: "Characterized attenuator or pad set",
    use: "50 Ω pads or a step attenuator with calibrated insertion loss and mismatch data across the band. Use values that put the sensor and receiver in their accurate ranges.",
    stage: "level",
  },
  {
    name: "RF cables, adapters and termination",
    use: "Low-loss 50 Ω coax, mating source and sensor adapters, an N-male connection to the SAN, the specified connector torque tool, and a frequency-rated 50 Ω termination. Include adapter changes in the uncertainty.",
    stage: "record",
  },
  {
    name: "EMI pulse / impulse calibration source",
    use: "Use a calibrated pulse source covering the applicable bands, including above 1 GHz. Use separate low- and high-band sources if needed. For prescribed gated-carrier tests, use a pulse-modulated RF source with characterized timing and level.",
    stage: "detectors",
    source: "filter",
  },
  {
    name: "Frequency and pulse references, as needed",
    use: "Use an independent calibrated frequency standard or counter when the CW source’s timebase accuracy is insufficient. Characterizing a gated source also needs a suitable calibrated fast scope or peak sensor for timing and on-state level.",
    stage: "detectors",
  },
  {
    name: "Procedure, certificates and bench log",
    use: "Gather supplier limits, applicable ANSI C63.2 / CISPR test points, calibration certificates, an environmental thermometer and the uncertainty worksheet. Retain raw traces with the run log.",
    stage: "record",
    source: "calibration",
  },
  {
    name: "Tekbox TBCG1-25MHz and 9 V battery",
    use: "A radiating source with 25 MHz tooth spacing for intermediate checks. Its internal antenna couples over the air to the pickup inside the enclosure.",
    stage: "comb",
    source: "comb",
  },
  {
    name: "Shielded fixture, pickup and feedthrough",
    use: "For the comb check only. Use a closed shielded enclosure or chamber, a band-appropriate receive antenna, repeatable mounting marks, a 50 Ω RF bulkhead and coax on both sides. Keep a baseline for each pickup and band.",
    stage: "comb",
    source: "comb",
  },
]

export const logColumns = [
  "Date",
  "Operator",
  "Temperature (deg C)",
  "Receiver model and serial",
  "Option",
  "Firmware / software",
  "Procedure and revision",
  "Stage",
  "Reference ID / serial",
  "Reference certificate / due date",
  "Cable / adapter / pad IDs",
  "Frequency (Hz)",
  "Frequency offset (Hz)",
  "Input / reference level",
  "Pad loss (dB)",
  "Bandwidth (Hz)",
  "Detector / gain / attenuation",
  "Waveform / width / repetition / dwell",
  "Expected value",
  "Indicated value",
  "Unit",
  "Signed error",
  "Expanded uncertainty / k",
  "Tolerance / decision rule",
  "Assessment / scope",
  "As found / as left",
  "Trace or baseline file",
  "Next confirmation date",
]
