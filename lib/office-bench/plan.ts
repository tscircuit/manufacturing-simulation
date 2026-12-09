export const dimensions = {
  separation: 3,
  envelopeRadius: 0.48,
  tableHeight: 0.8,
  initialAntennaHeight: 1.2,
} as const

export const cameras = [
  "Layout",
  "Floor plan",
  "Wiring",
  "PD meter",
  "Motor ports",
  "Antenna",
  "tinySA",
] as const
export type BenchView = (typeof cameras)[number]
export type Wiring = "unplugged" | "meter" | "direct"

interface BenchStage {
  id: string
  label: string
  title: string
  view: BenchView
  wiring: Wiring
  motor: "Off" | "PD check" | "Idle" | "Holding" | "Moving"
  actions: readonly string[]
  record: string
}

export const stages = [
  {
    id: "layout",
    label: "Layout",
    title: "Mark out the 3 m lane",
    view: "Layout",
    wiring: "unplugged",
    motor: "Off",
    actions: [
      "Place the secured motor, PD adapter and laptop on a nonconductive support about 0.80 m high. Dress both USB leads within the marked system boundary. Route the mains feed away from the lane.",
      "Tape 3.00 m on the floor from the near edge of that boundary to the point directly below the center of the Tekbox elements. Face the antenna broadside to the motor. Run the 50 Ω coax behind the mast to the battery-powered tinySA RF input.",
    ],
    record:
      "Photograph the room and bench. Measure the real boundary, spacing, ceiling clearance and initial antenna height.",
  },
  {
    id: "power",
    label: "USB-PD",
    title: "Insert the FNB58 in the power path",
    view: "Wiring",
    wiring: "meter",
    motor: "PD check",
    actions: [
      "Connect the laptop to DATA. On the other lead connect the PD adapter to the meter’s USB-C IN, then meter OUT to PWR. Leave trigger and protocol-test functions off. Let the controller request the profile.",
      "Read the operating point at idle, energized hold if supported, and during short moves at the normal and highest intended supported profiles. Stop the motor before changing the wiring.",
    ],
    record:
      "Write down actual requested PD profile, V, A and W, motor settings and any fault. The screen in this model is blank for your readings.",
  },
  {
    id: "background",
    label: "Background",
    title: "Capture the motor-off background",
    view: "Motor ports",
    wiring: "unplugged",
    motor: "Off",
    actions: [
      "Remove the inline meter. Leave both USB plugs disconnected at the motor and resting near their marked positions. Keep the host and PD charger on.",
      "On the tinySA select receive mode and peak/max hold. Save a background for each band and polarization at the marked height. Repeat the background when you change the geometry for a peak comparison. Match the powered run’s detector, bandwidth, gain and attenuation.",
    ],
    record:
      "Save the background CSV and screenshot with antenna height, polarization, cable positions and band. Note sources that mask a frequency.",
  },
  {
    id: "idle",
    label: "Idle",
    title: "Reconnect the normal shipping configuration",
    view: "Wiring",
    wiring: "direct",
    motor: "Idle",
    actions: [
      "Plug the laptop directly into DATA and the normal charger directly into PWR. Leave out the FNB58 for all RF measurements. Keep the fixture, cable dressing and antenna marks fixed.",
      "Enumerate the controller, keep the driver disabled and exercise normal host polling. Run at least three complete peak-hold sweeps per band and save both H and V.",
    ],
    record:
      "Save the idle trace with the sample serial, board revision, firmware build, cable lengths, charger, PD profile and settings.",
  },
  {
    id: "hold",
    label: "Hold",
    title: "Check the stationary energized motor",
    view: "Motor ports",
    wiring: "direct",
    motor: "Holding",
    actions: [
      "Enable the shipping firmware’s normal hold setting with the shaft stationary. If the build has no energized hold mode, record that and continue to Motion.",
      "Compare the same bands with the off trace. Check horizontal and vertical, four facing directions and the heights available below the actual ceiling. Revisit the strongest orientation.",
    ],
    record:
      "Record the supported hold setting, current limit, direction, antenna height and trace ID. Keep masked peaks open.",
  },
  {
    id: "motion",
    label: "Motion",
    title: "Repeat forward and reverse travel",
    view: "Layout",
    wiring: "direct",
    motor: "Moving",
    actions: [
      "Secure the body, keep the shaft clear and cycle forward and reverse for the entire sweep. Include typical travel and the highest normal speed, load and current combination the fitted unit supports.",
      "Try 0°, 90°, 180° and 270° with H and V. Return to the strongest direction, vary the antenna height and zoom the suspect frequency. Repeat off → on → off at identical receiver settings.",
    ],
    record:
      "Save raw dBm readings, traces and the worst-case photo. Log actual speed, load, PD profile and geometry for each candidate peak.",
  },
  {
    id: "record",
    label: "Record",
    title: "Save the physical observations",
    view: "tinySA",
    wiring: "unplugged",
    motor: "Off",
    actions: [
      "Stop and disconnect the motor. Save the dated record with the raw traces, settings, photos, unit ID, firmware build and operator. Keep the final configuration available for a repeat.",
      "Record the bands and AC-line measurements still open. The TBMA1B covers 30 MHz–3 GHz. If the shipping build’s highest clock is a 1.50 GHz PLL, the radiated investigation extends to 7.50 GHz. The FNB58 records DC operating conditions. AC-line work uses a mains LISN at the adapter.",
    ],
    record:
      "Keep the office observations with the separate formal test and release record. Enter measured values only.",
  },
] as const satisfies readonly BenchStage[]

export type Stage = (typeof stages)[number]
export const bands = [
  "30–200 MHz",
  "200–1000 MHz",
  "1–2 GHz",
  "2–3 GHz",
] as const
export type Band = (typeof bands)[number]
export const initialGeometry = {
  height: dimensions.initialAntennaHeight as number,
  vertical: false,
  azimuth: 0,
  band: bands[0] as Band,
}
export type Geometry = typeof initialGeometry

export function stageFromHash(hash: string): Stage {
  return stages.find((s) => "#" + s.id === hash) ?? stages[0]
}

const logColumns = [
  "Report ID",
  "Actual date/time and zone",
  "Operator",
  "Sample ID",
  "Board revision",
  "Firmware build",
  "Charger and host",
  "Cable types/lengths/routing",
  "Mode",
  "PD request V",
  "VBUS V",
  "Input A",
  "Input W",
  "Speed/load/current",
  "Band",
  "Frequency MHz",
  "Motor off dBm",
  "Motor on dBm",
  "Polarization",
  "Antenna center height m",
  "Azimuth deg",
  "Distance m",
  "Detector",
  "RBW/VBW",
  "Attenuation/gain",
  "Trace ID",
  "Photo ID",
  "Masked band or follow-up",
]
export const blankLog =
  "data:text/csv;charset=utf-8," +
  encodeURIComponent(logColumns.join(",") + "\r\n")
