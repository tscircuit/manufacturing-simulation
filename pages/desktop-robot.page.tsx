import { ManufacturingSimulationViewer } from "lib/viewer/manufacturing-simulation-viewer"

/** Compact, staged packing cell on the same integrated-motor factory floor. */
export default function DesktopRobotPage() {
  return <ManufacturingSimulationViewer productLine="integrated" desktopRobot />
}
