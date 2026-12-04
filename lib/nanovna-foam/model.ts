// Homogeneous, isotropic samples in a lossless air-filled TEM fixture.
// Conductivities and permittivities are illustrative inputs, not graphite recipes.
export const materials = {
  plain: {
    name: "Plain polyurethane",
    epsilonR: 1.12,
    sigma: 0.00002,
    color: "#727d87",
  },
  graphiteA: { name: "Graphite A", epsilonR: 3, sigma: 0.04, color: "#ae501e" },
  graphiteB: { name: "Graphite B", epsilonR: 8, sigma: 0.4, color: "#006c77" },
} as const
export type MaterialId = keyof typeof materials
export type Termination = "open" | "short" | "load" | "metal" | MaterialId
export const frequencies = Array.from({ length: 121 }, (_, i) => 30 + i)
export const SPEED_OF_LIGHT = 299792458
const EPSILON_0 = 8.8541878128e-12

// Normalized shorted-line impedance: z = tanh(j*k0*n*d)/n,
// n = sqrt(epsilonR - j*sigma/(omega*epsilon0)), muR = 1.
export function reflectedPower(
  frequencyMHz: number,
  thicknessMm: number,
  epsilonR: number,
  sigma: number,
) {
  const omega = 2 * Math.PI * frequencyMHz * 1e6
  const loss = sigma / (omega * EPSILON_0)
  const nReal = Math.sqrt((Math.hypot(epsilonR, loss) + epsilonR) / 2)
  const nLoss = loss / (2 * nReal)
  const kd = (omega / SPEED_OF_LIGHT) * (thicknessMm / 1000)
  const a = kd * nLoss
  const b = kd * nReal
  // tanh(a+jb) = (sinh(2a)+j*sin(2b))/(cosh(2a)+cos(2b)).
  // Compute Gamma directly to avoid a pole in z at quarter-wave resonance.
  const denominator = Math.cosh(2 * a) + Math.cos(2 * b)
  const x = Math.sinh(2 * a),
    y = Math.sin(2 * b)
  const u = nReal * denominator,
    v = -nLoss * denominator
  if (sigma === 0 || thicknessMm === 0) return 1
  return Math.min(
    1,
    ((x - u) ** 2 + (y - v) ** 2) / ((x + u) ** 2 + (y + v) ** 2),
  )
}

export function sweep(termination: Termination, thicknessMm: number) {
  return frequencies.map((mhz) => {
    if (termination === "load") return Number.NEGATIVE_INFINITY
    if (
      termination === "open" ||
      termination === "short" ||
      termination === "metal"
    )
      return 0
    const material = materials[termination]
    return (
      10 *
      Math.log10(
        reflectedPower(mhz, thicknessMm, material.epsilonR, material.sigma),
      )
    )
  })
}

export function formatDb(value: number) {
  if (!Number.isFinite(value)) return "−∞"
  if (value === 0) return "0.000"
  if (value < 0 && value > -0.0005) return "> −0.001"
  return value.toFixed(3).replace("-", "−")
}
