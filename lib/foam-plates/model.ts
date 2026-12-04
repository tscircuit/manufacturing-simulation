import { materials, type MaterialId } from "../nanovna-foam/model"

export const PLATE_SIDE_MM = 76.2
export const SPACING_MM = 3
const area = (PLATE_SIDE_MM / 1000) ** 2
const epsilon0 = 8.8541878128e-12
const z0 = 50

// A uniform sample and an optional air film in series span the fixed spacers.
// Only the overlapping copper squares carry flux in this lumped model.
export function plateResponse(
  material: MaterialId,
  frequencyMHz: number,
  gapUm = 0,
) {
  const { sigma, epsilonR } = materials[material]
  const omegaEpsilon = 2 * Math.PI * frequencyMHz * 1e6 * epsilon0
  const air = gapUm * 1e-6
  const sample = SPACING_MM / 1000 - air
  const susceptivity = omegaEpsilon * epsilonR
  const scale = sample / (area * (sigma ** 2 + susceptivity ** 2))
  const r = scale * sigma
  const x = -scale * susceptivity - air / (omegaEpsilon * area)
  const denom = (r + z0) ** 2 + x ** 2
  const real = (r ** 2 + x ** 2 - z0 ** 2) / denom
  const imag = (2 * z0 * x) / denom
  return {
    real,
    imag,
    db: 20 * Math.log10(Math.hypot(real, imag)),
    conductanceMs: (1000 * r) / (r ** 2 + x ** 2),
  }
}
