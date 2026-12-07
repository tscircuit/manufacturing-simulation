import { materials, type MaterialId } from "../nanovna-foam/model"

export const SAMPLE_SIDE_MM = 76.2
export const SPACING_MM = 8
export interface Overlap {
  width: number
  length: number
}
export const exampleOverlap: Overlap = {
  width: SAMPLE_SIDE_MM,
  length: SAMPLE_SIDE_MM,
}
const epsilon0 = 8.8541878128e-12
const z0 = 50

export function plateResponse(
  material: MaterialId,
  frequencyMHz: number,
  gapUm = 0,
  overlap = exampleOverlap,
) {
  const { sigma, epsilonR } = materials[material]
  const area =
    1e-6 *
    Math.min(overlap.width, SAMPLE_SIDE_MM) *
    Math.min(overlap.length, SAMPLE_SIDE_MM)
  const uncovered = overlap.width * overlap.length * 1e-6 - area
  const omegaEpsilon = 2 * Math.PI * frequencyMHz * 1e6 * epsilon0
  const air = gapUm * 1e-6
  const sample = SPACING_MM / 1000 - air
  const susceptivity = omegaEpsilon * epsilonR
  // The foam and its contact air film are in series under the covered area.
  const scale = sample / (area * (sigma ** 2 + susceptivity ** 2))
  const r = scale * sigma
  const x = -scale * susceptivity - air / (omegaEpsilon * area)
  const zSquared = r ** 2 + x ** 2
  const g = r / zSquared
  // Overlap outside the centered square adds an air capacitor in parallel.
  const b = -x / zSquared + (omegaEpsilon * uncovered) / (SPACING_MM / 1000)
  const denom = (1 + z0 * g) ** 2 + (z0 * b) ** 2
  const real = (1 - (z0 * g) ** 2 - (z0 * b) ** 2) / denom
  const imag = (-2 * z0 * b) / denom
  return {
    real,
    imag,
    db: 20 * Math.log10(Math.hypot(real, imag)),
    conductanceMs: 1000 * g,
  }
}
