import type { Point } from "lib/robot-assistance/motor-loading"

/** Concept dimensions, metres. Not MG400 specifications or a payload rating. */
export const DESKTOP_ARM = {
  upper: 0.22,
  fore: 0.22,
  shoulderHeight: 0.25,
  toolDrop: 0.125,
  base: [0.24, 0.065, 0.18] as Point,
  clearance: 0.025,
} as const

/** Elbow-up vertical-plane IK, with passive wrist levelling and a yaw axis. */
export function solveDesktopArm(tool: Point) {
  const [x, y, z] = tool
  const r = Math.hypot(x, z)
  const h = y + DESKTOP_ARM.toolDrop - DESKTOP_ARM.shoulderHeight
  const { upper: a, fore: b } = DESKTOP_ARM
  const d = Math.hypot(r, h)
  if (
    !tool.every(Number.isFinite) ||
    r < 0.075 ||
    d > a + b - 0.005 ||
    d < Math.abs(a - b) + 0.005
  )
    throw new Error("Desktop tool target outside conservative workspace")
  const elbow = -Math.acos(
    Math.max(-1, Math.min(1, (d * d - a * a - b * b) / (2 * a * b))),
  )
  const shoulder =
    Math.atan2(h, r) - Math.atan2(b * Math.sin(elbow), a + b * Math.cos(elbow))
  if (
    shoulder < (-10 * Math.PI) / 180 ||
    shoulder > (120 * Math.PI) / 180 ||
    elbow < (-130 * Math.PI) / 180
  )
    throw new Error("Target exceeds the supported joint stops")
  return { yaw: Math.atan2(x, z), shoulder, elbow, level: -shoulder - elbow }
}

export function desktopForward(
  pose: ReturnType<typeof solveDesktopArm>,
): Point {
  const { upper: a, fore: b, shoulderHeight: h, toolDrop: drop } = DESKTOP_ARM
  const r =
    a * Math.cos(pose.shoulder) + b * Math.cos(pose.shoulder + pose.elbow)
  return [
    r * Math.sin(pose.yaw),
    h +
      a * Math.sin(pose.shoulder) +
      b * Math.sin(pose.shoulder + pose.elbow) -
      drop,
    r * Math.cos(pose.yaw),
  ]
}
