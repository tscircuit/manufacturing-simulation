export const operatingStages = [
  {
    id: "layout",
    label: "Layout",
    title: "Set the measurement geometry",
    instruction:
      "Place the NEMA17 assembly, USB-PD supply, host and cables inside the marked rotating envelope. Measure 3 m from its near edge to the antenna reference point.",
    record:
      "Measure the actual ceiling, table height and antenna travel. Record the site-validation plots for this arrangement.",
  },
  {
    id: "floor",
    label: "Receiver floor",
    title: "Terminate the antenna cable",
    instruction:
      "Disconnect the antenna at the mast. Fit a 50 Ω load to the far end of the receive coax. Leave the receiver settings and cable route as they will be during the run.",
    record:
      "Save the terminated trace, bandwidth, detector, cable ID and gain settings. Verify sensitivity relative to the applicable limit.",
  },
  {
    id: "ambient",
    label: "Ambient",
    title: "Measure the office background",
    instruction:
      "Reconnect the antenna. Keep the host and cables in place and deenergize the controller, including USB backfeed. Capture both polarizations at the intended positions. Identify ambient signals that could hide a product emission.",
    record:
      "Record the peak ambient against the applicable limit, aiming for at least 6 dB clearance. Flag masked bands for resolution or repeat measurement.",
  },
  {
    id: "hold",
    label: "Motor hold",
    title: "Energize the motor at standstill",
    instruction:
      "Enable DATA and PWR in the recorded cable configuration. Hold the motor at the production current setting with phase chopping active. Exercise the host link and search both polarizations, heights and azimuths.",
    record:
      "Record firmware, current, supply, peripherals, cable routing and worst-case geometry. Recheck candidate peaks with the controller off.",
  },
  {
    id: "step",
    label: "Motor stepping",
    title: "Sweep the operating motor",
    instruction:
      "Run the representative motor, speeds, currents and loads specified for this product. Rotate the assembly and adjust antenna height and polarization to maximize each candidate emission.",
    record:
      "Capture the highest corrected emissions and their limits with the applicable detectors. Document the actual load, speed and orientation.",
  },
  {
    id: "record",
    label: "Test record",
    title: "Keep a record for each product",
    instruction:
      "Keep site and instrument evidence with the production configuration, photographs, floor, ambient and maximized traces. Record unresolved interference or sensitivity gaps explicitly.",
    record:
      "At about 50 units, repeat the office configuration on the same reference unit at the lab. Compare frequencies, corrected levels and setup differences. Investigate discrepancies and update the office method.",
  },
] as const

export type StageId = (typeof operatingStages)[number]["id"]
export type Band = "lower" | "upper"
export type View = "Layout" | "Motor" | "Antenna" | "Receiver"
export interface Setup {
  stage: StageId
  band: Band
  vertical: boolean
  height: number
  azimuth: number
  shield: boolean
}
export const stagesByBand = {
  lower: {
    range: "30 MHz–1 GHz",
    antenna: "Tekbox TBMA1B",
    detector: "120 kHz CISPR bandwidth · quasi-peak or conforming peak",
    support: "Bonded reference ground plane",
  },
  upper: {
    range: "1–5 GHz",
    antenna: "Calibrated broadband horn",
    detector: "1 MHz minimum RBW above 1 GHz · average and peak",
    support: "Proposed absorber over the ground plane",
  },
} as const
export const envelopeRadius = 0.48
export const antennaDistance = 3
export const motorX = envelopeRadius + antennaDistance
export const defaultSetup: Setup = {
  stage: "layout",
  band: "lower",
  vertical: false,
  height: 1.2,
  azimuth: 0,
  shield: false,
}

export const recordColumns = [
  "Product and board revision",
  "Unit serial",
  "Firmware hash",
  "Highest active oscillator MHz",
  "Power source and cable setup",
  "Load and operating mode",
  "Site validation record",
  "Equipment IDs and calibration dates",
  "Photo and trace references",
  "Frequency MHz",
  "Distance m",
  "Polarization",
  "Height m",
  "Azimuth deg",
  "Detector",
  "RBW kHz",
  "Receiver level dBuV",
  "Antenna factor dB/m",
  "Cable loss dB",
  "Preamp gain dB",
  "Corrected field dBuV/m",
  "Applicable limit dBuV/m",
  "Margin dB",
  "Terminated and ambient trace IDs",
  "Masked frequencies and disposition",
  "Uncertainty",
  "Operator and date",
  "Lab correlation reference",
]

// Indicated input power from six Dec 1 office sweeps with the stock whip and no EUT.
export const whipReadings = [
  { mhz: 104.5, dbm: [-46.66, -44.62, -45.12, -46.62, -48.12, -47.09] },
  { mhz: 150, dbm: [-101.09, -97.56, -94.06, -91.56, -97.56, -91.03] },
  { mhz: 300, dbm: [-99.06, -94.03, -94.53, -98.03, -95.53, -95.0] },
  { mhz: 450, dbm: [-108.81, -96.31, -97.31, -98.81, -96.81, -98.78] },
  { mhz: 750, dbm: [-52.69, -67.69, -55.19, -81.19, -86.69, -65.66] },
  { mhz: 909.25, dbm: [-101.47, -55.97, -101.47, -102.0, -104.0, -114.47] },
  { mhz: 2478, dbm: [-91.62, -90.12, -91.62, -56.12, -90.62, -91.59] },
] as const
