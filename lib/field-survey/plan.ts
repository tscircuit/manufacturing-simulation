import { CurvePath, LineCurve3, QuadraticBezierCurve3, Vector3 } from "three"

export const swapStart = 59
export const upperStart = swapStart + 8
export const packStart = upperStart + 20
export const returnStart = packStart + 16
export const duration = returnStart + 20
export const bands = {
  lower: { antenna: "TBMA1B", range: "30 MHz–3 GHz" },
  upper: { antenna: "ZA-048", range: "2.5–5 GHz" },
} as const

export const phases = [
  {
    id: "load",
    start: 0,
    title: "Check the cart",
    location: "2325 Third Street",
    detail:
      "Pack both antennas, the tripod, RF cable and adapter, tinySA with microSD, motor kit, wooden table, USB leads, laptop, PD bank and measuring tape on the Uline cart.",
  },
  {
    id: "walk",
    start: 5,
    title: "Walk to the meadow",
    location: "20th Street",
    detail:
      "Push the cart west along 20th, across Tennessee and into Esprit Park at Minnesota. The walk is compressed for playback.",
  },
  {
    id: "set",
    start: 23,
    title: "Set the 3 m spacing",
    location: "Esprit Park · south meadow",
    detail:
      "Park the cart behind the antenna. Set the motor on the wooden table and use the fiberglass tape to mark 3 m horizontally to the tripod-mounted antenna.",
  },
  {
    id: "connect",
    start: 36,
    title: "Connect the RF chain",
    location: "Esprit Park · south meadow",
    detail:
      "Seat the N plug on the antenna, lay the coax behind the tripod and screw the SMA plug onto the tinySA RF input on the cart.",
  },
  {
    id: "ambient",
    mode: "Ambient",
    start: 39,
    title: "Record the ambient",
    location: "Esprit Park · south meadow",
    detail:
      "Leave both controller USB plugs disconnected. Sweep on tinySA battery power in both polarizations. Save the ambient traces to microSD and record the setup.",
  },
  {
    id: "hold",
    mode: "Holding",
    start: 45,
    title: "Hold the motor",
    location: "Esprit Park · south meadow",
    detail:
      "Connect the USB-PD bank to PWR and the battery laptop to DATA. Command holding current and save horizontal and vertical traces with the same receiver settings.",
  },
  {
    id: "step",
    mode: "Stepping",
    start: 51,
    title: "Run the stepping sweep",
    location: "Esprit Park · south meadow",
    detail:
      "Step the motor with the same cable layout. Repeat both antenna polarizations and compare with the ambient and holding runs.",
  },
  {
    id: "swap",
    start: swapStart,
    title: "Swap to the ZA-048",
    location: "Esprit Park · south meadow",
    detail:
      "Power down the controller. Exchange the biconical for the ZA-048, aim its narrow end at the motor and reconnect the coax through the N-female to SMA-male adapter.",
  },
  {
    id: "ambient-high",
    mode: "Ambient",
    start: upperStart,
    title: "Record the upper-band ambient",
    location: "Esprit Park · south meadow",
    detail:
      "With the controller unpowered, sweep 2.5–5 GHz in Ultra mode. Save both polarizations. The 2.5–3 GHz overlap gives a cross-check with the Tekbox.",
  },
  {
    id: "hold-high",
    mode: "Holding",
    start: upperStart + 6,
    title: "Hold through 5 GHz",
    location: "Esprit Park · south meadow",
    detail:
      "Restore both USB connections and the same holding current. Save horizontal and vertical traces with the ZA-048 and log the adapter and cable loss.",
  },
  {
    id: "step-high",
    mode: "Stepping",
    start: upperStart + 12,
    title: "Step through 5 GHz",
    location: "Esprit Park · south meadow",
    detail:
      "Repeat the stepping load in both polarizations through 5 GHz. Compare with the upper-band ambient and holding traces.",
  },
  {
    id: "pack",
    start: packStart,
    title: "Stow the instruments",
    location: "Esprit Park · south meadow",
    detail:
      "Save the traces and record the receiver settings. Disconnect and coil the RF cable, unplug the controller, and stow the tripod, table and tape on the cart.",
  },
  {
    id: "return",
    start: returnStart,
    title: "Return to HQ",
    location: "20th Street → Third Street",
    detail:
      "Wheel the packed equipment back along 20th to the loading entrance at 2325 Third.",
  },
] as const

export const motorSite = new Vector3(-18.35, 0, -11.2)
export const antennaSite = new Vector3(motorSite.x - 3, 0, motorSite.z)
export const cartSite = new Vector3(-22.8, 0, -8)
const point = (x: number, z: number) => new Vector3(x, 0, z)
const corners = [
  point(17, 10),
  point(17, 0),
  point(-13.5, 0),
  point(-13.5, -8),
  cartSite,
]

// Streets are shortened for playback. Equipment and distances in the meadow are in metres.
export const route = new CurvePath<Vector3>()
let previous = corners[0]
for (let i = 1; i < corners.length - 1; i++) {
  const corner = corners[i]
  const before = corner
    .clone()
    .add(corners[i - 1].clone().sub(corner).setLength(0.8))
  const after = corner
    .clone()
    .add(corners[i + 1].clone().sub(corner).setLength(0.8))
  route.add(new LineCurve3(previous, before))
  route.add(new QuadraticBezierCurve3(before, corner, after))
  previous = after
}
route.add(new LineCurve3(previous, cartSite))

export const clamp = (n: number) => Math.max(0, Math.min(1, n))
export const ease = (n: number) => {
  const t = clamp(n)
  return t * t * (3 - 2 * t)
}
const interpolate = (a: Vector3, b: Vector3, t: number) =>
  a.clone().lerp(b, ease(t))

export function phaseAt(seconds: number) {
  return phases.findLast((phase) => seconds >= phase.start) ?? phases[0]
}

export function surveyOperation(t: number) {
  const phase = phaseAt(t)
  const mode = "mode" in phase ? phase.mode : undefined
  const end = phases[phases.indexOf(phase) + 1]?.start ?? duration
  const scanProgress = mode ? (t - phase.start) / (end - phase.start) : 0
  const swapProgress = clamp((t - swapStart) / (upperStart - swapStart))
  return {
    phase,
    mode,
    scanProgress,
    swapProgress,
    band: swapProgress < 0.5 ? bands.lower : bands.upper,
    vertical: ease((scanProgress - 0.46) / 0.08),
  }
}

// Position of the operator standing beside each kit. A complete out-and-back is
// part of both transfers so the second kit waits on the cart until it is collected.
const pickup = cartSite.clone().add(new Vector3(0.04, 0, -0.58))
const beside = (site: Vector3) => site.clone().add(new Vector3(0, 0, -0.55))
const besideTable = beside(motorSite)
const besideAntenna = beside(antennaSite)
const observation = cartSite.clone().add(new Vector3(-0.12, 0, 0.6))

function transfer(seconds: number, start: number) {
  return ease((seconds - start) / 3.3)
}

function setupWalk(t: number) {
  if (t < 1.2)
    return interpolate(
      cartSite.clone().add(new Vector3(0.88, 0, 0)),
      pickup,
      t / 1.2,
    )
  if (t < 5) return interpolate(pickup, besideTable, (t - 1.3) / 3.3)
  if (t < 8) return interpolate(besideTable, pickup, (t - 5) / 2.9)
  if (t < 12.5) return interpolate(pickup, besideAntenna, (t - 8.7) / 3.3)
  return interpolate(besideAntenna, observation, (t - 13) / 2.8)
}

export function sampleSurvey(seconds: number) {
  const t = Math.min(duration, Math.max(0, seconds))
  const operation = surveyOperation(t)
  const { phase, mode, scanProgress, swapProgress } = operation
  const back = phase.id === "return"
  const progress = back
    ? 1 - clamp((t - returnStart - 2) / 17)
    : clamp((t - 5) / 18)
  const cart = route.getPointAt(progress)
  const tangent = route.getTangentAt(progress)
  const cartYaw =
    Math.atan2(tangent.x, tangent.z) +
    (back ? Math.PI * ease((t - returnStart) / 2) : 0)
  const heading = point(Math.sin(cartYaw), Math.cos(cartYaw))
  const pusher = cart.clone().addScaledVector(heading, -0.88)
  const inField = t >= 23 && t < returnStart
  // Reversing the setup choreography puts each item back on the same shelf.
  const setupTime =
    t < packStart ? Math.min(16, t - 23) : Math.max(0, returnStart - t)
  const tableTravel = transfer(setupTime, 1.3)
  const antennaTravel = transfer(setupTime, 8.7)
  const tableOpen = ease((setupTime - 4.6) / 1.05)
  const antennaOpen = ease((setupTime - 12) / 1.05)
  const coaxPaidOut = ease((setupTime - 13) / 2.8)
  const exchanging = phase.id === "swap"
  const rfConnected =
    coaxPaidOut === 1 && !(swapProgress > 0.25 && swapProgress < 0.75)
  const walk = exchanging
    ? interpolate(
        observation,
        besideAntenna,
        Math.min(swapProgress, 1 - swapProgress) * 4,
      )
    : inField
      ? setupWalk(setupTime)
      : pusher
  const stepDirection = setupWalk(Math.min(16, setupTime + 0.06)).sub(
    setupWalk(Math.max(0, setupTime - 0.06)),
  )
  if (phase.id === "pack") stepDirection.negate()
  if (exchanging && (swapProgress < 0.25 || swapProgress > 0.75))
    stepDirection
      .copy(besideAntenna)
      .sub(observation)
      .multiplyScalar(swapProgress < 0.25 ? 1 : -1)
  const carrying =
    (tableTravel > 0 && tableTravel < 1) ||
    (antennaTravel > 0 && antennaTravel < 1)
  const fieldWalking = stepDirection.length() > 0.003
  const operatorYaw = !inField
    ? cartYaw
    : fieldWalking
      ? Math.atan2(stepDirection.x, stepDirection.z)
      : Math.atan2(cartSite.x - 0.38 - walk.x, cartSite.z + 0.04 - walk.z)
  const scanning = !!mode
  return {
    ...operation,
    cart,
    cartYaw,
    walk,
    operatorYaw,
    inField,
    carrying,
    tableTravel,
    antennaTravel,
    tableOpen,
    antennaOpen,
    coaxPaidOut,
    rfConnected,
    pushing: !inField,
    walking: inField
      ? fieldWalking
      : (t > 5 && t < 23) || (t > returnStart + 2 && t < duration - 1),
    scanning,
    savingTrace:
      scanning &&
      ((scanProgress > 0.4 && scanProgress < 0.47) || scanProgress > 0.91),
    motorOn: mode === "Holding" || mode === "Stepping",
    spinning: mode === "Stepping",
  }
}
